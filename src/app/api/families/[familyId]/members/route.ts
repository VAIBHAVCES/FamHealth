import { json, requireCtx, route } from "@/server/http/handler";
import { addMember, listMembers, memberInput } from "@/server/services/families";

type C = { params: Promise<{ familyId: string }> };

export const GET = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await listMembers(ctx, (await params).familyId));
});

export const POST = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await addMember(ctx, (await params).familyId, memberInput.parse(await json(req))), { status: 201 });
});
