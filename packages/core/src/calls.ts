import { notify, withOrg, getPool } from "./db.ts";
import type { CallContext } from "./actions.ts";

export async function findOrgByNumber(e164: string): Promise<{ organization_id: string; fallback_e164: string | null } | null> {
  // consulta pelo proprietário da ligação: é o único passo anterior a saber a organização
  const r = await getPool().query("select organization_id, fallback_e164 from phone_numbers where e164=$1", [e164]);
  return r.rows[0] ?? null;
}

export async function startCall(orgId: string, c: {
  environment: "live" | "test"; transport: "twilio" | "browser"; from?: string | null; to?: string | null; providerCallId?: string | null;
}): Promise<CallContext> {
  return withOrg(orgId, async (db) => {
    const o = (await db.query("select timezone, autonomy_level, action_overrides from organizations where id=$1", [orgId])).rows[0];
    const r = await db.query(
      "insert into calls(organization_id,environment,transport,from_e164,to_e164,provider_call_id) values($1,$2,$3,$4,$5,$6) returning id",
      [orgId, c.environment, c.transport, c.from ?? null, c.to ?? null, c.providerCallId ?? null]);
    await notify(db, orgId, "calls", r.rows[0].id);
    return { orgId, callId: r.rows[0].id, environment: c.environment, timezone: o.timezone, autonomy: o.autonomy_level,
      overrides: o.action_overrides, fromPhone: c.from ?? null, contactId: null, offered: new Map(), booked: new Set(), usage: {} };
  });
}

export async function addTranscript(ctx: { orgId: string; callId: string }, speaker: "caller" | "assistant", text: string, at = new Date()) {
  if (!text.trim()) return;
  await withOrg(ctx.orgId, async (db) => {
    // a análise precisa do texto; se a organização não guarda transcrições, é apagado logo a seguir à análise
    await db.query("insert into call_transcripts(organization_id,call_id,speaker,text,at) values($1,$2,$3,$4,$5)", [ctx.orgId, ctx.callId, speaker, text.trim(), at]);
    await notify(db, ctx.orgId, "calls", ctx.callId);
  });
}

export async function addEvent(ctx: { orgId: string; callId: string }, type: string, data: unknown = {}) {
  await withOrg(ctx.orgId, (db) => db.query("insert into call_events(organization_id,call_id,type,data) values($1,$2,$3,$4)",
    [ctx.orgId, ctx.callId, type, JSON.stringify(data)]));
}

export async function endCall(ctx: { orgId: string; callId: string }, status: "completed" | "failed" | "transferred", metrics: unknown = {}) {
  await withOrg(ctx.orgId, async (db) => {
    const r = await db.query(
      "update calls set status=$2, ended_at=now(), metrics=$3 where id=$1 and status='active' returning extract(epoch from now()-started_at) secs",
      [ctx.callId, status, JSON.stringify(metrics)]);
    if (!r.rowCount) return;
    await db.query("insert into usage_events(organization_id,call_id,kind,quantity) values($1,$2,'voice_seconds',$3)", [ctx.orgId, ctx.callId, r.rows[0].secs]);
    await db.query("insert into jobs(organization_id,kind,payload) values($1,'analyze_call',$2)", [ctx.orgId, JSON.stringify({ callId: ctx.callId })]);
    await notify(db, ctx.orgId, "calls", ctx.callId);
  });
}
