import { getDb } from "@/server/db";
import { setSessionCookie } from "@/server/http/handler";
import { createSession, upsertGoogleUser } from "@/server/services/auth";

/**
 * Local development only: sign in as any email without Google.
 * Disabled unless NODE_ENV is not "production" AND DEV_LOGIN=1.
 */
export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" || process.env.DEV_LOGIN !== "1") {
    return new Response("Not found", { status: 404 });
  }
  const url = new URL(req.url);
  const email = url.searchParams.get("email");
  if (!email) return new Response("?email= required", { status: 400 });
  const db = await getDb();
  const user = await upsertGoogleUser(db, { sub: `dev-${email}`, email, name: email.split("@")[0] });
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  return Response.redirect(new URL("/", url.origin).toString(), 302);
}
