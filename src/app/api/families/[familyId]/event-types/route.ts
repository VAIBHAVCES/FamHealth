import { requireCtx, route } from "@/server/http/handler";
import { requireRole } from "@/server/services/access";
import { listEventTypes } from "@/server/services/event-types";

export const GET = route(async (_req, { params }: { params: Promise<{ familyId: string }> }) => {
  const ctx = await requireCtx();
  const { familyId } = await params;
  await requireRole(ctx, familyId);
  return Response.json(await listEventTypes(ctx.db, familyId));
});
