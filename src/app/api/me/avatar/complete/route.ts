import { json, requireCtx, route } from "@/server/http/handler";
import { completeAvatarUpload } from "@/server/services/avatars";

export const POST = route(async (req) => Response.json(await completeAvatarUpload(await requireCtx(), await json(req))));
