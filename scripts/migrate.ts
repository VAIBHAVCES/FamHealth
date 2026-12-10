/** Applies SQL migrations and seeds built-in record types. Runs on every deploy. */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../src/server/db/schema";
import type { Db } from "../src/server/db";
import { seedEventTypes } from "../src/server/services/event-types";

async function main() {
  const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (or DIRECT_DATABASE_URL for migrations)");
  const client = postgres(url, { max: 1, prepare: false });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seedEventTypes(db as unknown as Db);
  await client.end();
  console.log("Migrations applied and record types seeded.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
