import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFileSync } from "node:fs";
const env = process.env;
function pool() {
  const url = new URL(env.DATABASE_URL);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw Error("Expected PostgreSQL URL");
  const local =
    !env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local)
    for (const key of [...url.searchParams.keys()])
      if (key.startsWith("ssl")) url.searchParams.delete(key);
  const pool = new pg.Pool({
    connectionString: url.href,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
    ...(!local && {
      ssl: {
        rejectUnauthorized: true,
        ...(env.PG_CA && { ca: env.PG_CA.replaceAll("\\n", "\n") }),
      },
    }),
  });
  pool.on("error", () => console.error("Database connection interrupted"));
  return pool;
}
const db = env.DATABASE_URL
  ? pool()
  : new PGlite(process.env.DATA_DIR || "./data");
const sql = readFileSync("migration.sql", "utf8");
if (db.exec) await db.exec(sql);
else if (
  env.DB_AUTO_MIGRATE !== "0" ||
  process.argv[1]?.endsWith("migrate.js")
) {
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(762151)");
    await client.query(sql);
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
export const close = () => (db.end ? db.end() : db.close());
const query =
  (d) =>
  async (s, ...args) =>
    (await d.query(s, args)).rows;
export const q = query(db);
export async function tx(fn) {
  if (db.transaction) return db.transaction((t) => fn(query(t)));
  const c = await db.connect();
  try {
    await c.query("begin");
    let result = await fn(query(c));
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
