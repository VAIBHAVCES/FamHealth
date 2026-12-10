import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export { schema };
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let current: Db | null = null;

/** Tests inject an in-memory PGlite database here. */
export function setDb(db: Db | null) {
  current = db;
}

export async function getDb(): Promise<Db> {
  if (current) return current;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const [{ drizzle }, { default: postgres }] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("postgres"),
  ]);
  // prepare:false keeps it compatible with Supabase's transaction pooler (port 6543).
  const client = postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX ?? 5) });
  current = drizzle(client, { schema }) as unknown as Db;
  return current;
}
