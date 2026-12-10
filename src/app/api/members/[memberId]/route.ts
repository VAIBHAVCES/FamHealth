import { json, requireCtx, route } from "@/server/http/handler";
import { deleteMember, getMember, memberInput, updateMember } from "@/server/services/families";

type C = { params: Promise<{ memberId: string }> };

export const GET = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await getMember(ctx, (await params).memberId));
});

export const PATCH = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await updateMember(ctx, (await params).memberId, memberInput.partial().parse(await json(req))));
});

export const DELETE = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  await deleteMember(ctx, (await params).memberId);
  return Response.json({ ok: true });
});
