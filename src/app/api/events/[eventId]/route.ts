import { json, requireCtx, route } from "@/server/http/handler";
import { deleteEvent, getEvent, updateEvent } from "@/server/services/events";

type C = { params: Promise<{ eventId: string }> };

export const GET = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await getEvent(ctx, (await params).eventId));
});

export const PATCH = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await updateEvent(ctx, (await params).eventId, await json(req)));
});

export const DELETE = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  await deleteEvent(ctx, (await params).eventId);
  return Response.json({ ok: true });
});
