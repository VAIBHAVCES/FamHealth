import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/server/db";

/** Used by the daily keep-alive job so the free Supabase project is never paused. */
export async function GET() {
  await connection();
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
