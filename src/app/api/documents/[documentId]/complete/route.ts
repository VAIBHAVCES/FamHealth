import { requireCtx, route } from "@/server/http/handler";
import { completeUpload } from "@/server/services/documents";

/** Step 2 of an upload: the server re-hashes the stored bytes and marks the file stored. */
export const POST = route(async (_req, { params }: { params: Promise<{ documentId: string }> }) => {
  const ctx = await requireCtx();
  return Response.json(await completeUpload(ctx, (await params).documentId));
});
