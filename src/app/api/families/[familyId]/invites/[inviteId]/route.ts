import { requireCtx, route } from "@/server/http/handler";
import { revokeInvite } from "@/server/services/families";

export const DELETE = route(async (_req, { params }: { params: Promise<{ familyId: string; inviteId: string }> }) => {
  const ctx = await requireCtx();
  const p = await params;
  await revokeInvite(ctx, p.familyId, p.inviteId);
  return Response.json({ ok: true });
});
