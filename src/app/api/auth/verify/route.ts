import { getDb } from "@/server/db";
import { setSessionCookie } from "@/server/http/handler";
import { createSession } from "@/server/services/auth";
import { verifyEmail } from "@/server/services/email-auth";

/** Target of the confirmation email: confirms the address, signs the user in, and goes home. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const go = (path: string) => Response.redirect(new URL(path, url.origin).toString(), 302);
  const token = url.searchParams.get("token");
  if (!token) return go("/?error=link_invalid");
  try {
    const db = await getDb();
    const user = await verifyEmail(db, token);
    if (!user) return go("/?error=link_invalid");
    const s = await createSession(db, user.id);
    await setSessionCookie(s.token, s.expiresAt);
    return go("/");
  } catch (e) {
    console.error("Email confirmation failed", e);
    return go("/?error=signin_failed");
  }
}
