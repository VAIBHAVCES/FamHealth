import { json, requireCtx, route } from "@/server/http/handler";
import { createFamily, createFamilyInput } from "@/server/services/families";

export const POST = route(async (req) => {
  const ctx = await requireCtx();
  return Response.json(await createFamily(ctx, createFamilyInput.parse(await json(req))), { status: 201 });
});
