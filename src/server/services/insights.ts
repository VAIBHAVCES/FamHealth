import { and, asc, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { document, event, observation } from "../db/schema";
import { requireMember } from "./access";
import type { Ctx } from "./context";

export const seriesQuery = z.object({
  code: z.string().min(1).max(64),
  from: z.coerce.date(),
  to: z.coerce.date(),
});

export async function observationSeries(ctx: Ctx, memberId: string, q: z.infer<typeof seriesQuery>) {
  await requireMember(ctx, memberId);
  return ctx.db
    .select({ id: observation.id, eventId: observation.eventId, value: observation.value, unit: observation.unit, context: observation.context, observedAt: observation.observedAt })
    .from(observation)
    .where(and(eq(observation.memberId, memberId), eq(observation.code, q.code), gte(observation.observedAt, q.from), lt(observation.observedAt, q.to)))
    .orderBy(asc(observation.observedAt))
    .limit(5000);
}

/** Summary card for a member: last visit, next follow-up, last sugar, spend this month. */
export async function memberSummary(ctx: Ctx, memberId: string, now = new Date()) {
  const m = await requireMember(ctx, memberId);
  const live = and(eq(event.memberId, memberId), isNull(event.deletedAt), eq(event.status, "confirmed"));

  const [lastVisit] = await ctx.db.select().from(event).where(and(live, eq(event.typeKey, "doctor_visit"), lt(event.occurredAt, now))).orderBy(desc(event.occurredAt)).limit(1);

  const today = new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
  const [nextFollowUp] = await ctx.db
    .select({ id: event.id, title: event.title, on: sql<string>`${event.data}->>'followUpOn'` })
    .from(event)
    .where(and(live, eq(event.typeKey, "doctor_visit"), sql`${event.data}->>'followUpOn' >= ${today}`))
    .orderBy(sql`${event.data}->>'followUpOn' asc`)
    .limit(1);

  const [lastSugar] = await ctx.db
    .select({ value: observation.value, unit: observation.unit, context: observation.context, observedAt: observation.observedAt })
    .from(observation)
    .where(and(eq(observation.memberId, memberId), eq(observation.code, "glucose")))
    .orderBy(desc(observation.observedAt))
    .limit(1);

  // Month boundaries in India time (UTC+05:30).
  const IST_MS = 330 * 60 * 1000;
  const ist = new Date(now.getTime() + IST_MS);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_MS);
  const [spend] = await ctx.db
    .select({
      total: sql<string>`coalesce(sum(
        case when ${event.typeKey} = 'bill' then (${event.data}->>'amount')::numeric
             when ${event.typeKey} = 'doctor_visit' then coalesce((${event.data}->>'fee')::numeric, 0)
             else 0 end), 0)`,
    })
    .from(event)
    .where(and(live, gte(event.occurredAt, monthStart)));

  const [docs] = await ctx.db
    .select({ count: sql<number>`count(*)::int` })
    .from(document)
    .where(and(eq(document.memberId, memberId), isNull(document.deletedAt), eq(document.status, "stored")));

  return {
    member: m,
    lastVisit: lastVisit ?? null,
    nextFollowUp: nextFollowUp ?? null,
    lastSugar: lastSugar ?? null,
    spendThisMonth: Number(spend?.total ?? 0),
    documentCount: docs?.count ?? 0,
  };
}
