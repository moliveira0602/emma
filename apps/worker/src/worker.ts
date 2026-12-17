import { analyzeCall, applyRetention, closePool, endCall, getPool, sendQueuedEmail } from "@emma/core";

export async function runOnce() {
  const db = await getPool().connect();
  try {
    await db.query("begin");
    const job = (await db.query(
      "select * from jobs where done_at is null and attempts < 5 and run_after <= now() order by id limit 1 for update skip locked")).rows[0];
    if (!job) { await db.query("commit"); return false; }
    try {
      if (job.kind === "analyze_call") await analyzeCall(job.organization_id, job.payload.callId, { canRetry: job.attempts < 4 });
      else if (job.kind === "send_email") await sendQueuedEmail(job.organization_id, job.payload.emailId);
      await db.query("update jobs set done_at=now() where id=$1", [job.id]);
    } catch (e) {
      await db.query("update jobs set attempts=attempts+1, last_error=$2, run_after=now() + make_interval(secs => 15 * power(2, attempts)::int) where id=$1",
        [job.id, (e as Error).message.slice(0, 500)]);
      console.error(`tarefa ${job.id} falhou:`, (e as Error).message);
    }
    await db.query("commit");
    return true;
  } finally { db.release(); }
}

async function maintenance() {
  // chamadas órfãs (serviço de voz reiniciado a meio) são fechadas para não ficarem "em direto"
  const stale = await getPool().query("select id, organization_id from calls where status='active' and started_at < now() - interval '2 hours'");
  for (const c of stale.rows) await endCall({ orgId: c.organization_id, callId: c.id }, "failed");
  for (const o of (await getPool().query("select id from organizations")).rows) await applyRetention(o.id);
}

if (process.argv[1]?.endsWith("worker.ts")) {
  let stop = false;
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (stop = true));
  let last = 0;
  while (!stop) {
    if (Date.now() - last > 3_600_000) { last = Date.now(); await maintenance().catch((e) => console.error(e.message)); }
    const worked = await runOnce().catch((e) => (console.error(e.message), false));
    if (!worked) await new Promise((r) => setTimeout(r, 1500));
  }
  await closePool();
}
