import { cookies } from "next/headers";
import { getDb } from "@/server/db";
import { route } from "@/server/http/handler";
import { SESSION_COOKIE, deleteSession } from "@/server/services/auth";

export const POST = route(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(await getDb(), token);
  jar.delete(SESSION_COOKIE);
  return Response.json({ ok: true });
});
