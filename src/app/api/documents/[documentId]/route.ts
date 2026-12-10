import { json, requireCtx, route } from "@/server/http/handler";
import { deleteDocument, getDocument, updateDocument } from "@/server/services/documents";

type C = { params: Promise<{ documentId: string }> };

export const GET = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await getDocument(ctx, (await params).documentId));
});

export const PATCH = route(async (req, { params }: C) => {
  const ctx = await requireCtx();
  return Response.json(await updateDocument(ctx, (await params).documentId, await json(req)));
});

export const DELETE = route(async (_req, { params }: C) => {
  const ctx = await requireCtx();
  await deleteDocument(ctx, (await params).documentId);
  return Response.json({ ok: true });
});
