if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
try {
  const { q, close } = await import("./db.js");
  await q("select recovery_hash from users limit 0");
  await close();
  console.log("PostgreSQL schema verified");
} catch {
  console.error(
    "Migration failed. Check database credentials, CA and DDL permissions.",
  );
  process.exitCode = 1;
}
