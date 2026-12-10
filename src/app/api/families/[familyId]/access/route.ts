import { requireCtx, route } from "@/server/http/handler";
import { listAccess } from "@/server/services/families";

export const GET = route(async (_req, { params }: { params: Promise<{ familyId: string }> }) => {
  const ctx = await requireCtx();
  return Response.json(await listAccess(ctx, (await params).familyId));
});
