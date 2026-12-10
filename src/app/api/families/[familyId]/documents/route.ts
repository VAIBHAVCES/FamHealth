import { requireCtx, route, searchParams } from "@/server/http/handler";
import { listDocuments, listDocumentsQuery } from "@/server/services/documents";

export const GET = route(async (req, { params }: { params: Promise<{ familyId: string }> }) => {
  const ctx = await requireCtx();
  const q = listDocumentsQuery.parse(searchParams(req));
  return Response.json(await listDocuments(ctx, (await params).familyId, q));
});
