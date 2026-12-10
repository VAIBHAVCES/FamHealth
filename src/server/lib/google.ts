import { Google } from "arctic";

export function googleClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const base = process.env.APP_URL;
  if (!id || !secret || !base) throw new Error("Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and APP_URL");
  return new Google(id, secret, `${base.replace(/\/$/, "")}/api/auth/google/callback`);
}
