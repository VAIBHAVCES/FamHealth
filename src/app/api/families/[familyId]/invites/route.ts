import { json, requireCtx, route } from "@/server/http/handler";
import { createInvite, inviteInput } from "@/server/services/families";

export const POST = route(async (req, { params }: { params: Promise<{ familyId: string }> }) => {
  const ctx = await requireCtx();
  return Response.json(await createInvite(ctx, (await params).familyId, inviteInput.parse(await json(req))), { status: 201 });
});
