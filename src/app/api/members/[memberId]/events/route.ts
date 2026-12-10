import { json, requireCtx, route, searchParams } from "@/server/http/handler";
import { createEvent, latestMemberEvents, listEventsQuery, listMemberEvents } from "@/server/services/events";

type C = { params: Promise<{ memberId: string }> };

/** ?from&to[&type] for a date range, or ?type&latest=N for the newest N of a type. */
export const GET = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  const { memberId } = await params;
  const sp = searchParams(req);
  if (sp.latest && sp.type) return Response.json(await latestMemberEvents(ctx, memberId, sp.type, Number(sp.latest) || 20));
  return Response.json(await listMemberEvents(ctx, memberId, listEventsQuery.parse(sp)));
});

export const POST = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await createEvent(ctx, (await params).memberId, await json(req)), { status: 201 });
});
