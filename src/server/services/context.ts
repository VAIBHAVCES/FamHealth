import type { Db } from "../db";

/** Who is acting, and on which database. Every service takes this first. */
export type Ctx = {
  db: Db;
  userId: string;
  email: string;
};
