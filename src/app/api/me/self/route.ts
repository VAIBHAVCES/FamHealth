import { z } from "zod";
import { json, requireCtx, route } from "@/server/http/handler";
import { createSelfMember } from "@/server/services/families";

const input = z.object({ familyId: z.uuid(), name: z.string().trim().min(1).max(100) });

/** Creates the signed-in user's own health profile; it is then shown in all their families. */
export const POST = route(async (req) => {
  const ctx = await requireCtx();
  return Response.json(await createSelfMember(ctx, input.parse(await json(req))), { status: 201 });
});
