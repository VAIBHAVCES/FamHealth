import { json, requireCtx, route } from "@/server/http/handler";
import { removeAvatar, startAvatarUpload } from "@/server/services/avatars";

/** Starts a profile picture upload: returns a short-lived signed PUT link. */
export const POST = route(async (req) => Response.json(await startAvatarUpload(await requireCtx(), await json(req))));

export const DELETE = route(async () => Response.json(await removeAvatar(await requireCtx())));
