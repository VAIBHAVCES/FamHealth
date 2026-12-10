import { Google, generateCodeVerifier, generateState } from "arctic";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { googleClient } from "@/server/lib/google";

export async function GET() {
  await connection(); // never prerender: state is per request
  const google: Google = googleClient();
  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = google.createAuthorizationURL(state, verifier, ["openid", "email", "profile"]);
  url.searchParams.set("prompt", "select_account");
  const jar = await cookies();
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 600 };
  jar.set("fh_oauth_state", state, opts);
  jar.set("fh_oauth_verifier", verifier, opts);
  return Response.redirect(url.toString(), 302);
}
