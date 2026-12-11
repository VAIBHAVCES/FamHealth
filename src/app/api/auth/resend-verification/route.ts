import { getDb } from "@/server/db";
import { json, route } from "@/server/http/handler";
import { resendVerification } from "@/server/services/email-auth";

export const POST = route(async (req) => {
  await resendVerification(await getDb(), await json(req));
  return Response.json({ ok: true });
});
