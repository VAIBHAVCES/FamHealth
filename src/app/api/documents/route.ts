import { json, requireCtx, route } from "@/server/http/handler";
import { createUpload } from "@/server/services/documents";

/** Step 1 of an upload: register the file and get a short-lived signed URL to PUT the bytes. */
export const POST = route(async (req) => {
  const ctx = await requireCtx();
  return Response.json(await createUpload(ctx, await json(req)), { status: 201 });
});
