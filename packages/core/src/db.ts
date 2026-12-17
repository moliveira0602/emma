import pg from "pg";

let pool: pg.Pool | undefined;
export function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL em falta");
  return (pool ??= new pg.Pool({ connectionString: url, max: 10 }));
}
export async function closePool() { await pool?.end(); pool = undefined; }

export type Db = pg.PoolClient;

/** Transação confinada a uma organização: o papel emma_app está sujeito a row level security. */
export async function withOrg<T>(orgId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await getPool().connect();
  try {
    await db.query("begin");
    await db.query("set local role emma_app");
    await db.query("select set_config('app.org_id', $1, true)", [orgId]);
    const out = await fn(db);
    await db.query("commit");
    return out;
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

export async function notify(db: Db, orgId: string, topic: "pipeline" | "calls" | "agenda", id?: string) {
  await db.query("select pg_notify('emma_events', $1)", [JSON.stringify({ orgId, topic, id })]);
}
export async function audit(db: Db, orgId: string, actor: string, action: string, data: unknown = {}) {
  await db.query("insert into audit_logs(organization_id,actor,action,data) values($1,$2,$3,$4)", [orgId, actor, action, JSON.stringify(data)]);
}
