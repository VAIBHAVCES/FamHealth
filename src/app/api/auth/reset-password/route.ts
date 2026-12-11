import { getDb } from "@/server/db";
import { json, route, setSessionCookie } from "@/server/http/handler";
import { createSession } from "@/server/services/auth";
import { resetPassword } from "@/server/services/email-auth";

export const POST = route(async (req) => {
  const db = await getDb();
  const user = await resetPassword(db, await json(req));
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  return Response.json({ ok: true });
});
