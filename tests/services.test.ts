import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { HttpError } from "@/server/lib/errors";
import type { MemoryStorage } from "@/server/lib/storage";
import { createSession, validateSession } from "@/server/services/auth";
import { completeUpload, createUpload, documentUrl, getDocument, listDocuments } from "@/server/services/documents";
import { createEvent, deleteEvent, getEvent, listMemberEvents, updateEvent } from "@/server/services/events";
import { addMember, createFamily, createInvite, createSelfMember, dashboard, deleteMember, getMember, listMembers, listMyFamilies, removeAccess, updateMember } from "@/server/services/families";
import { memberSummary, observationSeries } from "@/server/services/insights";
import type { Ctx } from "@/server/services/context";
import { makeUser, setupTestDb } from "./helpers";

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
  it("any signed-in user can create a family and lands on a dashboard", async () => {
    const stranger = await makeUser(db, "stranger@example.com");
    expect(await dashboard(stranger)).toEqual({ families: [], self: null });
    const f = await createFamily(stranger, { name: "Stranger family", addSelfAs: "Stranger" });
    const d = await dashboard(stranger);
    expect(d.families).toMatchObject([{ id: f.id, name: "Stranger family", role: "owner", members: [{ name: "Stranger" }] }]);
    expect(d.self?.name).toBe("Stranger");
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

describe("a person's records follow them into every family", () => {
  const range = { from: new Date(0), to: new Date("2100-01-01") };

  it("shares a signed-in member's own records, read only, with every family they belong to", async () => {
    // Vaibhav's profile lives in "Family"; he also joins his in-laws' family.
    const inlaw = await makeUser(db, "inlaw@example.com");
    const inlaws = await createFamily(inlaw, { name: "In-laws", addSelfAs: "Inlaw" });
    await createInvite(inlaw, inlaws.id, { email: "owner@example.com", role: "member" });

    const self = (await dashboard(owner)).self!;
    expect(self.name).toBe("Vaibhav");
    const ev = await createEvent(owner, self.id, { typeKey: "sugar_reading", occurredAt: new Date("2026-12-08T07:30:00+05:30"), data: { value: 120, context: "fasting" } });

    // The in-laws see Vaibhav (shared from Family) but not Papa, who has no login.
    const seen = await listMembers(inlaw, inlaws.id);
    expect(seen.map((m) => [m.name, m.sharedFrom, m.canEdit])).toEqual([
      ["Vaibhav", "Family", false],
      ["Inlaw", null, true],
    ]);
    expect(await status(getEvent(inlaw, ev.id))).toBe(200);
    expect((await listMemberEvents(inlaw, self.id, range)).map((e) => e.id)).toEqual([ev.id]);
    expect((await memberSummary(inlaw, self.id)).lastSugar?.value).toBe(120);
    expect(await status(getMember(inlaw, papaId))).toBe(404);

    // ...read only for them.
    expect(await status(createEvent(inlaw, self.id, { typeKey: "note", occurredAt: new Date(), data: {} }))).toBe(403);
    expect(await status(updateEvent(inlaw, ev.id, { notes: "x" }))).toBe(403);
    expect(await status(deleteEvent(inlaw, ev.id))).toBe(403);
    expect(await status(updateMember(inlaw, self.id, { name: "x" }))).toBe(403);
    expect(await status(deleteMember(inlaw, self.id))).toBe(403);

    // Vaibhav sees and edits his own records from the in-laws' family too.
    expect((await listMembers(owner, inlaws.id)).find((m) => m.id === self.id)?.canEdit).toBe(true);

    // The in-laws' own members do not leak into Vaibhav's family.
    expect((await listMembers(owner, familyId)).map((m) => m.name)).toEqual(["Vaibhav", "Papa"]);
  });

  it("shares a member's files with their other families", async () => {
    const inlaw = await makeUser(db, "inlaw@example.com");
    const inlaws = await createFamily(inlaw, { name: "In-laws" });
    await createInvite(inlaw, inlaws.id, { email: "owner@example.com", role: "viewer" });
    const self = (await dashboard(owner)).self!;
    const bytes = new TextEncoder().encode("report");
    const sha = createHash("sha256").update(bytes).digest("hex");
    const { document: doc } = await createUpload(owner, { memberId: self.id, filename: "r.pdf", mime: "application/pdf", sizeBytes: bytes.byteLength, sha256: sha, kind: "lab_report", documentDate: "2026-12-01" });
    storage.objects.set(doc.storageKey, bytes);
    await completeUpload(owner, doc.id);
    await createUpload(owner, { memberId: papaId, filename: "p.pdf", mime: "application/pdf", sizeBytes: bytes.byteLength, sha256: sha, kind: "lab_report", documentDate: "2026-12-01" });

    expect((await listDocuments(inlaw, inlaws.id, {})).map((d) => d.id)).toEqual([doc.id]);
    expect(await status(documentUrl(inlaw, doc.id, true))).toBe(200);
    expect(await listDocuments(inlaw, inlaws.id, { memberId: papaId })).toEqual([]);
  });

  it("stops sharing when the person leaves the family", async () => {
    const inlaw = await makeUser(db, "inlaw@example.com");
    const inlaws = await createFamily(inlaw, { name: "In-laws" });
    await createInvite(inlaw, inlaws.id, { email: "owner@example.com", role: "member" });
    const self = (await dashboard(owner)).self!;
    expect(await status(getMember(inlaw, self.id))).toBe(200);
    await removeAccess(inlaw, inlaws.id, owner.userId);
    expect(await status(getMember(inlaw, self.id))).toBe(404);
  });

  it("keeps one personal profile per user", async () => {
    const second = await createFamily(owner, { name: "Second", addSelfAs: "Vaibhav again" });
    expect((await listMembers(owner, second.id)).map((m) => [m.name, m.sharedFrom])).toEqual([["Vaibhav", "Family"]]);
    expect(await status(createSelfMember(owner, { familyId: second.id, name: "x" }))).toBe(400);

    const sis = await makeUser(db, "sis@example.com");
    await createInvite(owner, familyId, { email: "sis@example.com", role: "viewer" });
    const m = await createSelfMember(sis, { familyId, name: "Sis" });
    // A viewer in the family can still keep their own records.
    expect(await status(createEvent(sis, m.id, { typeKey: "note", occurredAt: new Date(), data: {} }))).toBe(200);
    expect((await dashboard(sis)).self?.id).toBe(m.id);
  });
});
