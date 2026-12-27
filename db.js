import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFileSync } from "node:fs";
const db = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : new PGlite(process.env.DATA_DIR || "./data");
const sql = readFileSync("migration.sql", "utf8");
if (db.exec) await db.exec(sql);
else await db.query(sql);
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
