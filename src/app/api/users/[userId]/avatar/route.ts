import { z } from "zod";
import { notFound } from "@/server/lib/errors";
import { requireCtx, route } from "@/server/http/handler";
import { AVATAR_URL_TTL_SECONDS, avatarSignedUrl } from "@/server/services/avatars";

/**
 * Redirects signed-in viewers to a 1-hour signed link for a user's uploaded photo. The `?v=`
 * in the app's URL changes with every new photo, so the redirect can be cached a little
 * less than the link lasts.
 */
export const GET = route(async (_req, { params }: { params: Promise<{ userId: string }> }) => {
  const ctx = await requireCtx();
  const userId = z.uuid().safeParse((await params).userId);
  if (!userId.success) throw notFound("No profile picture");
  const url = await avatarSignedUrl(ctx.db, userId.data);
  return new Response(null, {
    status: 302,
    headers: { location: url, "cache-control": `private, max-age=${AVATAR_URL_TTL_SECONDS - 300}` },
  });
});
