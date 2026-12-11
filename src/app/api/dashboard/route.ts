import { requireCtx, route } from "@/server/http/handler";
import { dashboard } from "@/server/services/families";

export const GET = route(async () => {
  const ctx = await requireCtx();
  return Response.json(await dashboard(ctx));
});
