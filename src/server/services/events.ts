import { and, asc, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { document, event, link, observation, type EventTypeUi } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { requireMember, requireRole } from "./access";
import { audit } from "./audit";
import type { Ctx } from "./context";
import { getEventType, renderTitle, validateEventData } from "./event-types";

export const createEventInput = z.object({
  typeKey: z.string().min(1).max(64),
  occurredAt: z.coerce.date(),
  title: z.string().trim().max(200).optional(),
  notes: z.string().max(5000).optional(),
  data: z.record(z.string(), z.unknown()).default({}),
  documentIds: z.array(z.uuid()).max(50).optional(),
});

export const updateEventInput = createEventInput.omit({ typeKey: true }).partial();

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function writeObservations(
  tx: Tx,
  ui: EventTypeUi,
  ev: { id: string; familyId: string; memberId: string; occurredAt: Date },
  data: Record<string, unknown>,
) {
  await tx.delete(observation).where(eq(observation.eventId, ev.id));
  const rows = (ui.observations ?? []).flatMap((rule) => {
    const value = data[rule.valueField];
    if (typeof value !== "number" || !Number.isFinite(value)) return [];
    const unit = (rule.unitField && (data[rule.unitField] as string)) || rule.defaultUnit || null;
    const context = rule.contextField ? ((data[rule.contextField] as string) ?? null) : null;
    return [{ familyId: ev.familyId, memberId: ev.memberId, eventId: ev.id, code: rule.code, value, unit, context, observedAt: ev.occurredAt }];
  });
  if (rows.length) await tx.insert(observation).values(rows);
}

async function setDocumentLinks(tx: Tx, familyId: string, eventId: string, documentIds: string[]) {
  if (documentIds.length) {
    const docs = await tx
      .select({ id: document.id })
      .from(document)
      .where(and(inArray(document.id, documentIds), eq(document.familyId, familyId), isNull(document.deletedAt)));
    if (docs.length !== new Set(documentIds).size) throw badRequest("One of the attached files was not found");
  }
  await tx
    .delete(link)
    .where(and(eq(link.fromKind, "event"), eq(link.fromId, eventId), eq(link.relation, "source_document")));
  if (documentIds.length) {
    await tx
      .insert(link)
      .values([...new Set(documentIds)].map((toId) => ({ familyId, fromKind: "event", fromId: eventId, relation: "source_document", toKind: "document", toId })))
      .onConflictDoNothing();
  }
}

export async function createEvent(ctx: Ctx, memberId: string, raw: unknown) {
  const input = createEventInput.parse(raw);
  const m = await requireMember(ctx, memberId, "member");
  const t = await getEventType(ctx.db, m.familyId, input.typeKey);
  const data = validateEventData(t, input.data);
  const ev = await ctx.db.transaction(async (tx) => {
    const [ev] = await tx
      .insert(event)
      .values({
        familyId: m.familyId,
        memberId,
        typeKey: t.key,
        schemaVersion: t.version,
        occurredAt: input.occurredAt,
        title: input.title || renderTitle(t.ui.titleTemplate, t.label, data),
        notes: input.notes ?? null,
        data,
        createdBy: ctx.userId,
      })
      .returning();
    await writeObservations(tx, t.ui, ev, data);
    if (input.documentIds) await setDocumentLinks(tx, m.familyId, ev.id, input.documentIds);
    return ev;
  });
  await audit(ctx, m.familyId, "create", "event", ev.id, { type: t.key });
  return ev;
}

async function loadEvent(ctx: Ctx, eventId: string) {
  const [ev] = await ctx.db.select().from(event).where(and(eq(event.id, eventId), isNull(event.deletedAt)));
  if (!ev) throw notFound("Record not found");
  return ev;
}

export async function updateEvent(ctx: Ctx, eventId: string, raw: unknown) {
  const input = updateEventInput.parse(raw);
  const ev = await loadEvent(ctx, eventId);
  try {
    await requireRole(ctx, ev.familyId, "member");
  } catch (e) {
    if ((e as { status?: number }).status === 404) throw notFound("Record not found");
    throw e;
  }
  const t = await getEventType(ctx.db, ev.familyId, ev.typeKey, ev.schemaVersion);
  const data = input.data !== undefined ? validateEventData(t, input.data) : ev.data;
  const updated = await ctx.db.transaction(async (tx) => {
    const [u] = await tx
      .update(event)
      .set({
        occurredAt: input.occurredAt ?? ev.occurredAt,
        title: input.title !== undefined ? input.title || renderTitle(t.ui.titleTemplate, t.label, data) : input.data !== undefined && ev.title === renderTitle(t.ui.titleTemplate, t.label, ev.data) ? renderTitle(t.ui.titleTemplate, t.label, data) : ev.title,
        notes: input.notes !== undefined ? input.notes : ev.notes,
        data,
        updatedAt: new Date(),
      })
      .where(eq(event.id, eventId))
      .returning();
    await writeObservations(tx, t.ui, u, data);
    if (input.documentIds) await setDocumentLinks(tx, ev.familyId, ev.id, input.documentIds);
    return u;
  });
  await audit(ctx, ev.familyId, "update", "event", eventId);
  return updated;
}

export async function deleteEvent(ctx: Ctx, eventId: string) {
  const ev = await loadEvent(ctx, eventId);
  try {
    await requireRole(ctx, ev.familyId, "member");
  } catch (e) {
    if ((e as { status?: number }).status === 404) throw notFound("Record not found");
    throw e;
  }
  await ctx.db.transaction(async (tx) => {
    await tx.update(event).set({ deletedAt: new Date() }).where(eq(event.id, eventId));
    await tx.delete(observation).where(eq(observation.eventId, eventId));
  });
  await audit(ctx, ev.familyId, "delete", "event", eventId);
}

async function attachDocuments<T extends { id: string }>(db: Db, events: T[]) {
  if (!events.length) return events.map((e) => ({ ...e, documents: [] as DocSummary[] }));
  const rows = await db
    .select({ eventId: link.fromId, id: document.id, title: document.title, originalFilename: document.originalFilename, mime: document.mime, kind: document.kind })
    .from(link)
    .innerJoin(document, and(eq(document.id, link.toId), isNull(document.deletedAt)))
    .where(and(eq(link.fromKind, "event"), eq(link.relation, "source_document"), inArray(link.fromId, events.map((e) => e.id))));
  return events.map((e) => ({ ...e, documents: rows.filter((r) => r.eventId === e.id).map((r) => ({ id: r.id, title: r.title, originalFilename: r.originalFilename, mime: r.mime, kind: r.kind })) }));
}
export type DocSummary = { id: string; title: string | null; originalFilename: string; mime: string; kind: string };

export async function getEvent(ctx: Ctx, eventId: string) {
  const ev = await loadEvent(ctx, eventId);
  try {
    await requireRole(ctx, ev.familyId);
  } catch (e) {
    if ((e as { status?: number }).status === 404) throw notFound("Record not found");
    throw e;
  }
  const [withDocs] = await attachDocuments(ctx.db, [ev]);
  return withDocs;
}

export const listEventsQuery = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
  type: z.string().max(64).optional(),
});

/** Events in [from, to) for one member, oldest first, each with its source documents. */
export async function listMemberEvents(ctx: Ctx, memberId: string, q: z.infer<typeof listEventsQuery>) {
  await requireMember(ctx, memberId);
  const rows = await ctx.db
    .select()
    .from(event)
    .where(
      and(
        eq(event.memberId, memberId),
        isNull(event.deletedAt),
        gte(event.occurredAt, q.from),
        lt(event.occurredAt, q.to),
        q.type ? eq(event.typeKey, q.type) : undefined,
      ),
    )
    .orderBy(asc(event.occurredAt))
    .limit(2000);
  return attachDocuments(ctx.db, rows);
}

/** Most recent events of a type, newest first. */
export async function latestMemberEvents(ctx: Ctx, memberId: string, type: string, limit = 20) {
  await requireMember(ctx, memberId);
  const rows = await ctx.db
    .select()
    .from(event)
    .where(and(eq(event.memberId, memberId), isNull(event.deletedAt), eq(event.typeKey, type)))
    .orderBy(desc(event.occurredAt))
    .limit(Math.min(limit, 200));
  return attachDocuments(ctx.db, rows);
}
