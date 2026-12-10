import { requireCtx, route } from "@/server/http/handler";
import { removeAccess } from "@/server/services/families";

export const DELETE = route(async (_req, { params }: { params: Promise<{ familyId: string; userId: string }> }) => {
  const ctx = await requireCtx();
  const p = await params;
  await removeAccess(ctx, p.familyId, p.userId);
  return Response.json({ ok: true });
});
