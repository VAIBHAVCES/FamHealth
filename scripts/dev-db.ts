/**
 * Local development database: an embedded Postgres (PGlite) served on port 5433, stored in
 * ./.local-db. No Docker or Postgres install needed. Not for production.
 *   npm run dev:db   then   DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

async function main() {
  const db = await PGlite.create("./.local-db");
  const server = new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  console.log("Local Postgres ready: postgres://postgres@127.0.0.1:5433/postgres");
  const stop = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main();
