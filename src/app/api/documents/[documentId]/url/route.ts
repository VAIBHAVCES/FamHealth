import { requireCtx, route } from "@/server/http/handler";
import { documentUrl } from "@/server/services/documents";

/** Redirects to a 5-minute signed link for the original. ?download=1 forces a download. */
export const GET = route(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const ctx = await requireCtx();
  const download = new URL(req.url).searchParams.get("download") === "1";
  const url = await documentUrl(ctx, (await params).documentId, !download);
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
});
