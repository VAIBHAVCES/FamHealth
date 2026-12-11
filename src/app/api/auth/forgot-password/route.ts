import { getDb } from "@/server/db";
import { json, route } from "@/server/http/handler";
import { requestPasswordReset } from "@/server/services/email-auth";

/** Always answers ok, so it cannot be used to find out who has an account. */
export const POST = route(async (req) => {
  await requestPasswordReset(await getDb(), await json(req));
  return Response.json({ ok: true });
});
