import { requireCtx, route, searchParams } from "@/server/http/handler";
import { observationSeries, seriesQuery } from "@/server/services/insights";

export const GET = route(async (req, { params }: { params: Promise<{ memberId: string }> }) => {
  const ctx = await requireCtx();
  return Response.json(await observationSeries(ctx, (await params).memberId, seriesQuery.parse(searchParams(req))));
});
