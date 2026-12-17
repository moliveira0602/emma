import { readdir, readFile } from "node:fs/promises";
import { closePool, getPool } from "./db.ts";

export async function migrate(log = console.log) {
  const dir = new URL("../migrations/", import.meta.url);
  const db = await getPool().connect();
  try {
    await db.query("select pg_advisory_lock(727274)");
    await db.query("create table if not exists schema_migrations(name text primary key, at timestamptz default now())");
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      const done = await db.query("select 1 from schema_migrations where name=$1", [file]);
      if (done.rowCount) continue;
      await db.query("begin");
      try {
        await db.query(await readFile(new URL(file, dir), "utf8"));
        await db.query("insert into schema_migrations(name) values($1)", [file]);
        await db.query("commit");
        log(`migração aplicada: ${file}`);
      } catch (e) {
        await db.query("rollback");
        throw e;
      }
    }
  } finally {
    await db.query("select pg_advisory_unlock(727274)");
    db.release();
  }
}

if (process.argv[1]?.endsWith("migrate.ts")) await migrate().finally(closePool);
