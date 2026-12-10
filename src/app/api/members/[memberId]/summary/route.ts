import { requireCtx, route } from "@/server/http/handler";
import { memberSummary } from "@/server/services/insights";

export const GET = route(async (_req, { params }: { params: Promise<{ memberId: string }> }) => {
  const ctx = await requireCtx();
  return Response.json(await memberSummary(ctx, (await params).memberId));
});
