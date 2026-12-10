import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { setDb, type Db } from "@/server/db";
import * as schema from "@/server/db/schema";
import { MemoryStorage, setStorage } from "@/server/lib/storage";
import { upsertGoogleUser } from "@/server/services/auth";
import type { Ctx } from "@/server/services/context";
import { seedEventTypes } from "@/server/services/event-types";

export async function setupTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(drizzle(client, { schema }), { migrationsFolder: "./drizzle" });
  await seedEventTypes(db);
  setDb(db);
  const storage = new MemoryStorage();
  setStorage(storage);
  return { db, storage, client };
}

export async function makeUser(db: Db, email: string): Promise<Ctx> {
  const u = await upsertGoogleUser(db, { sub: `sub-${email}`, email, name: email.split("@")[0] });
  return { db, userId: u.id, email: u.email };
}
