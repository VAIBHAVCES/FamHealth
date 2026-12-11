import { and, desc, eq, gte, ilike, inArray, isNull, lte, or } from "drizzle-orm";
import { z } from "zod";
import { document, event, link } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { getStorage } from "../lib/storage";
import { familyMembers, requireMember, requireRole } from "./access";
import { audit } from "./audit";
import type { Ctx } from "./context";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
export const DOCUMENT_KINDS = ["prescription", "lab_report", "bill", "discharge_summary", "scan_or_xray", "other"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const createUploadInput = z.object({
  memberId: z.uuid(),
  filename: z.string().trim().min(1).max(255),
  mime: z.string().refine((m) => ALLOWED_MIME.includes(m), "Only PDF and photos (JPEG, PNG, WebP, HEIC) are allowed"),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES, "Files must be 25 MB or smaller"),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  kind: z.enum(DOCUMENT_KINDS).default("other"),
  title: z.string().trim().max(200).optional(),
  documentDate: isoDate,
  revisionOf: z.uuid().optional(),
});

/**
 * Originals are content-addressed: `families/<family>/originals/<sha256>`. The same bytes
 * are stored once per family and never overwritten, so every document revision keeps its
 * exact original for as long as the revision exists.
 */
export const originalKey = (familyId: string, sha256: string) => `families/${familyId}/originals/${sha256}`;

export async function createUpload(ctx: Ctx, raw: unknown) {
  const input = createUploadInput.parse(raw);
  const m = await requireMember(ctx, input.memberId, "member");
  if (input.revisionOf) {
    const [prev] = await ctx.db.select({ id: document.id }).from(document).where(and(eq(document.id, input.revisionOf), eq(document.familyId, m.familyId)));
    if (!prev) throw badRequest("The document being replaced was not found");
  }
  const storageKey = originalKey(m.familyId, input.sha256);
  const storage = getStorage();
  const alreadyStored = await storage.exists(storageKey);
  const [doc] = await ctx.db
    .insert(document)
    .values({
      familyId: m.familyId,
      memberId: m.id,
      kind: input.kind,
      title: input.title || null,
      sha256: input.sha256,
      sizeBytes: input.sizeBytes,
      mime: input.mime,
      originalFilename: input.filename,
      storageKey,
      status: alreadyStored ? "stored" : "pending",
      documentDate: input.documentDate,
      revisionOf: input.revisionOf ?? null,
      uploadedBy: ctx.userId,
    })
    .returning();
  const uploadUrl = alreadyStored ? null : await storage.presignPut(storageKey, input.mime, input.sizeBytes);
  await audit(ctx, m.familyId, "upload_start", "document", doc.id, { dedup: alreadyStored });
  return { document: doc, uploadUrl };
}

/** Files follow their member: whoever can see (or edit) the member can see (or edit) them. */
async function loadDocument(ctx: Ctx, id: string, min?: "member") {
  const [doc] = await ctx.db.select().from(document).where(and(eq(document.id, id), isNull(document.deletedAt)));
  if (!doc) throw notFound("File not found");
  try {
    await requireMember(ctx, doc.memberId, min);
  } catch (e) {
    if ((e as { status?: number }).status === 404) throw notFound("File not found");
    throw e;
  }
  return doc;
}

/** Verifies the uploaded bytes match the declared size and SHA-256 before marking stored. */
export async function completeUpload(ctx: Ctx, id: string) {
  const doc = await loadDocument(ctx, id, "member");
  if (doc.status === "stored") return doc;
  const storage = getStorage();
  const info = await storage.inspect(doc.storageKey);
  if (!info) throw badRequest("The file has not finished uploading");
  if (info.sha256 !== doc.sha256 || info.sizeBytes !== doc.sizeBytes) {
    // The key is derived from the declared hash, so wrong bytes there must not stay.
    await storage.delete(doc.storageKey);
    throw badRequest("The uploaded file did not match its checksum. Please try again.");
  }
  const [updated] = await ctx.db.update(document).set({ status: "stored" }).where(eq(document.id, id)).returning();
  await audit(ctx, doc.familyId, "upload_complete", "document", id);
  return updated;
}

export const listDocumentsQuery = z.object({
  memberId: z.uuid().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  kind: z.enum(DOCUMENT_KINDS).optional(),
  q: z.string().trim().max(100).optional(),
});

/** Files of everyone shown in the family, including people whose profile lives in another family. */
export async function listDocuments(ctx: Ctx, familyId: string, q: z.infer<typeof listDocumentsQuery>) {
  await requireRole(ctx, familyId);
  const memberIds = (await familyMembers(ctx, familyId)).map(({ m }) => m.id);
  if (q.memberId && !memberIds.includes(q.memberId)) return [];
  if (!memberIds.length) return [];
  const term = q.q ? `%${q.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  return ctx.db
    .select()
    .from(document)
    .where(
      and(
        inArray(document.memberId, q.memberId ? [q.memberId] : memberIds),
        isNull(document.deletedAt),
        eq(document.status, "stored"),
        q.memberId ? eq(document.memberId, q.memberId) : undefined,
        q.from ? gte(document.documentDate, q.from) : undefined,
        q.to ? lte(document.documentDate, q.to) : undefined,
        q.kind ? eq(document.kind, q.kind) : undefined,
        term ? or(ilike(document.originalFilename, term), ilike(document.title, term)) : undefined,
      ),
    )
    .orderBy(desc(document.documentDate), desc(document.createdAt))
    .limit(500);
}

export async function getDocument(ctx: Ctx, id: string) {
  const doc = await loadDocument(ctx, id);
  const events = await ctx.db
    .select({ id: event.id, title: event.title, typeKey: event.typeKey, occurredAt: event.occurredAt })
    .from(link)
    .innerJoin(event, and(eq(event.id, link.fromId), isNull(event.deletedAt)))
    .where(and(eq(link.toKind, "document"), eq(link.toId, id), eq(link.relation, "source_document")));
  return { ...doc, events };
}

export const updateDocumentInput = z.object({
  kind: z.enum(DOCUMENT_KINDS).optional(),
  title: z.string().trim().max(200).nullable().optional(),
  documentDate: isoDate.optional(),
});

/** Only metadata can change. The original bytes never do. */
export async function updateDocument(ctx: Ctx, id: string, raw: unknown) {
  const input = updateDocumentInput.parse(raw);
  const doc = await loadDocument(ctx, id, "member");
  const [u] = await ctx.db.update(document).set(input).where(eq(document.id, id)).returning();
  await audit(ctx, doc.familyId, "update", "document", id);
  return u;
}

/** Soft delete: hides the record. Bytes are kept (other revisions may share them). */
export async function deleteDocument(ctx: Ctx, id: string) {
  const doc = await loadDocument(ctx, id, "member");
  await ctx.db.update(document).set({ deletedAt: new Date() }).where(eq(document.id, id));
  await audit(ctx, doc.familyId, "delete", "document", id);
}

export async function documentUrl(ctx: Ctx, id: string, inline: boolean) {
  const doc = await loadDocument(ctx, id);
  if (doc.status !== "stored") throw badRequest("This file has not finished uploading");
  const url = await getStorage().presignGet(doc.storageKey, { filename: doc.originalFilename, mime: doc.mime, inline });
  await audit(ctx, doc.familyId, inline ? "view" : "download", "document", id);
  return url;
}
