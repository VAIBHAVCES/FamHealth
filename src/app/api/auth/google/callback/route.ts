import { decodeIdToken } from "arctic";
import { cookies } from "next/headers";
import { getDb } from "@/server/db";
import { setSessionCookie } from "@/server/http/handler";
import { googleClient } from "@/server/lib/google";
import { createSession, upsertGoogleUser } from "@/server/services/auth";

type GoogleClaims = { sub: string; email: string; email_verified?: boolean; name?: string; picture?: string };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("fh_oauth_state")?.value;
  const verifier = jar.get("fh_oauth_verifier")?.value;
  jar.delete("fh_oauth_state");
  jar.delete("fh_oauth_verifier");
  const fail = (reason: string) => Response.redirect(new URL(`/?error=${reason}`, url.origin).toString(), 302);
  if (!code || !state || !expected || !verifier || state !== expected) return fail("signin_expired");
  try {
    const tokens = await googleClient().validateAuthorizationCode(code, verifier);
    // The ID token comes straight from Google's token endpoint over TLS, so decoding is enough.
    const claims = decodeIdToken(tokens.idToken()) as GoogleClaims;
    if (!claims.email || claims.email_verified === false) return fail("email_not_verified");
    const db = await getDb();
    const user = await upsertGoogleUser(db, { sub: claims.sub, email: claims.email, name: claims.name, picture: claims.picture });
    const { token, expiresAt } = await createSession(db, user.id);
    await setSessionCookie(token, expiresAt);
    return Response.redirect(new URL("/", url.origin).toString(), 302);
  } catch (e) {
    console.error("Google sign-in failed", e);
    return fail("signin_failed");
  }
}
