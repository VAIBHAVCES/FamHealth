import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { HttpError } from "@/server/lib/errors";
import type { MemoryStorage } from "@/server/lib/storage";
import { createSession, validateSession } from "@/server/services/auth";
import { completeUpload, createUpload, documentUrl, getDocument, listDocuments } from "@/server/services/documents";
import { createEvent, deleteEvent, getEvent, listMemberEvents, updateEvent } from "@/server/services/events";
import { addMember, createFamily, createInvite, listMyFamilies } from "@/server/services/families";
import { memberSummary, observationSeries } from "@/server/services/insights";
import type { Ctx } from "@/server/services/context";
import { makeUser, setupTestDb } from "./helpers";

process.env.OWNER_EMAILS = "owner@example.com";

let db: Db;
let storage: MemoryStorage;
let owner: Ctx;
let familyId: string;
let papaId: string;

beforeEach(async () => {
  ({ db, storage } = await setupTestDb());
  owner = await makeUser(db, "owner@example.com");
  const f = await createFamily(owner, { name: "Family", addSelfAs: "Vaibhav" });
  familyId = f.id;
  papaId = (await addMember(owner, familyId, { name: "Papa" })).id;
});

const status = async (p: Promise<unknown>) => {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    if ((e as Error).name === "ZodError") return 400;
    throw e;
  }
};

describe("sign-in and access", () => {
  it("only OWNER_EMAILS can create a family", async () => {
    const stranger = await makeUser(db, "stranger@example.com");
    expect(await status(createFamily(stranger, { name: "x" }))).toBe(403);
  });

  it("invites grant access on next sign-in, with the invited role", async () => {
    await createInvite(owner, familyId, { email: "Sis@Example.com", role: "viewer" });
    const sis = await makeUser(db, "sis@example.com");
    expect(await listMyFamilies(sis)).toEqual([{ id: familyId, name: "Family", role: "viewer" }]);
    // viewers can read but not write
    expect(await status(listMemberEvents(sis, papaId, { from: new Date(0), to: new Date() }))).toBe(200);
    expect(await status(createEvent(sis, papaId, { typeKey: "note", occurredAt: new Date(), data: {} }))).toBe(403);
  });

  it("other families' data is invisible", async () => {
    process.env.OWNER_EMAILS = "owner@example.com,other@example.com";
    const other = await makeUser(db, "other@example.com");
    await createFamily(other, { name: "Other" });
    expect(await status(listMemberEvents(other, papaId, { from: new Date(0), to: new Date() }))).toBe(404);
    expect(await status(addMember(other, familyId, { name: "x" }))).toBe(404);
  });

  it("sessions are stored hashed and validate", async () => {
    const { token } = await createSession(db, owner.userId);
    expect((await validateSession(db, token))?.id).toBe(owner.userId);
    expect(await validateSession(db, token + "x")).toBeNull();
  });
});

describe("records", () => {
  it("sugar readings validate, get a title and feed the glucose series", async () => {
    const at = new Date("2026-12-08T07:30:00+05:30");
    const ev = await createEvent(owner, papaId, { typeKey: "sugar_reading", occurredAt: at, data: { value: 142, context: "fasting" } });
    expect(ev.title).toBe("Sugar 142 mg/dL");
    expect(ev.data).toMatchObject({ unit: "mg/dL" });
    await createEvent(owner, papaId, { typeKey: "sugar_reading", occurredAt: new Date("2026-12-08T14:00:00+05:30"), data: { value: 188, context: "post_meal" } });
    const series = await observationSeries(owner, papaId, { code: "glucose", from: new Date("2026-12-01"), to: new Date("2026-12-31") });
    expect(series.map((s) => s.value)).toEqual([142, 188]);

    await updateEvent(owner, ev.id, { data: { value: 150, context: "fasting" } });
    expect((await getEvent(owner, ev.id)).title).toBe("Sugar 150 mg/dL");
    await deleteEvent(owner, ev.id);
    const after = await observationSeries(owner, papaId, { code: "glucose", from: new Date("2026-12-01"), to: new Date("2026-12-31") });
    expect(after.map((s) => s.value)).toEqual([188]);
  });

  it("rejects data that does not match the type's schema", async () => {
    expect(await status(createEvent(owner, papaId, { typeKey: "sugar_reading", occurredAt: new Date(), data: { value: "high" } }))).toBe(400);
    expect(await status(createEvent(owner, papaId, { typeKey: "sugar_reading", occurredAt: new Date(), data: { value: 100, context: "fasting", extra: 1 } }))).toBe(400);
    expect(await status(createEvent(owner, papaId, { typeKey: "no_such_type", occurredAt: new Date(), data: {} }))).toBe(400);
  });

  it("doctor visits store the medicines prescribed that day and appear in the summary", async () => {
    await createEvent(owner, papaId, {
      typeKey: "doctor_visit",
      occurredAt: new Date("2026-12-01T11:00:00+05:30"),
      data: {
        doctor: "Dr Sharma",
        hospital: "City Hospital",
        followUpOn: "2027-01-05",
        fee: 500,
        medicines: [
          { name: "Metformin", strength: "500 mg", dose: "1-0-1", timing: "after_food", durationDays: 30, purpose: "Diabetes" },
          { name: "Telmisartan", strength: "40 mg", dose: "1-0-0", purpose: "BP" },
        ],
      },
    });
    await createEvent(owner, papaId, { typeKey: "bill", occurredAt: new Date("2026-12-02T10:00:00+05:30"), data: { amount: 820, vendor: "Apollo Pharmacy", category: "pharmacy" } });
    const s = await memberSummary(owner, papaId, new Date("2026-12-10T12:00:00+05:30"));
    expect(s.lastVisit?.title).toBe("Visit: Dr Sharma");
    expect((s.lastVisit?.data as { medicines: unknown[] }).medicines).toHaveLength(2);
    expect(s.nextFollowUp?.on).toBe("2027-01-05");
    expect(s.spendThisMonth).toBe(1320);
  });
});

describe("documents", () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 fake prescription");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const base = () => ({ memberId: papaId, filename: "rx.pdf", mime: "application/pdf", sizeBytes: bytes.byteLength, sha256: sha, kind: "prescription", documentDate: "2026-12-01" });

  it("stores originals by hash, verifies the upload, and dedupes", async () => {
    const { document: doc, uploadUrl } = await createUpload(owner, base());
    expect(uploadUrl).toBeTruthy();
    expect(doc.storageKey).toBe(`families/${familyId}/originals/${sha}`);
    expect(await status(completeUpload(owner, doc.id))).toBe(400); // nothing uploaded yet
    storage.objects.set(doc.storageKey, bytes);
    expect((await completeUpload(owner, doc.id)).status).toBe("stored");

    const second = await createUpload(owner, { ...base(), filename: "rx-again.pdf" });
    expect(second.uploadUrl).toBeNull();
    expect(second.document.status).toBe("stored");
    expect(await listDocuments(owner, familyId, { memberId: papaId })).toHaveLength(2);
    expect(await documentUrl(owner, doc.id, false)).toContain(sha);
  });

  it("rejects bytes that do not match the declared hash and removes them", async () => {
    const { document: doc } = await createUpload(owner, base());
    storage.objects.set(doc.storageKey, new TextEncoder().encode("tampered"));
    expect(await status(completeUpload(owner, doc.id))).toBe(400);
    expect(storage.objects.has(doc.storageKey)).toBe(false);
  });

  it("links documents to events in both directions", async () => {
    const { document: doc } = await createUpload(owner, base());
    storage.objects.set(doc.storageKey, bytes);
    await completeUpload(owner, doc.id);
    const ev = await createEvent(owner, papaId, { typeKey: "doctor_visit", occurredAt: new Date("2026-12-01"), data: { doctor: "Dr A" }, documentIds: [doc.id] });
    expect((await getEvent(owner, ev.id)).documents.map((d) => d.id)).toEqual([doc.id]);
    expect((await getDocument(owner, doc.id)).events.map((e) => e.id)).toEqual([ev.id]);
  });

  it("rejects unsupported file types", async () => {
    expect(await status(createUpload(owner, { ...base(), mime: "application/zip" }))).toBe(400);
  });
});
