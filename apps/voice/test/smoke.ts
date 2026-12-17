// Teste manual contra o fornecedor REAL (gasta créditos). Uso: tsx apps/voice/test/smoke.ts <motor> <open|closed> <fala.wav>...
// Um nome começado por "!" é dito por cima da assistente (interrupção).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import WebSocket from "ws";
import { closePool, getPool, migrate, seedOrganization, signTicket, withOrg } from "@emma/core";
import { buildVoiceServer } from "../src/server.ts";
import { configureStudio441 } from "../../../infra/clientes/studio441.ts";

const [engine = "gemini", hours = "open", ...files] = process.argv.slice(2);
const turns = files.map((f) => {
  const wav = readFileSync(f.replace(/^!/, ""));
  return { interrupt: f.startsWith("!"), pcm: wav.subarray(wav.indexOf("data") + 8) };
});
await migrate(() => {});
const orgId = randomUUID();
await withOrg(orgId, async (db) => {
  await db.query("insert into organizations(id,name) values($1,'Escritório de Teste')", [orgId]);
  await seedOrganization(db, orgId, "Escritório de Teste");
  await db.query("insert into professionals(organization_id,name,areas) values($1,'Dra. Exemplo',$2)", [orgId, ["Direito do Trabalho"]]);
});
await configureStudio441(orgId);
const app = await buildVoiceServer();
await app.listen({ port: 0 });
const ticket = signTicket({ kind: "simulator", orgId, from: "+351900000077", engine, hours }, 60);
const ws = new WebSocket(`ws://127.0.0.1:${(app.server.address() as any).port}/browser?ticket=${ticket}`);
let received = 0, playEnd = 0, started = Date.now();
const gaps: number[] = [];
const log = (...a: unknown[]) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s`, ...a);
let speaking: (typeof turns)[number] | null = null, next = 0, offset = 0, heardSinceTurn = false, spokeAt = 0, audioStart = 0;
const undue: number[] = [], stops: number[] = [];
ws.on("message", (raw) => {
  const e = JSON.parse(String(raw));
  if (e.type === "audio") {
    const ms = Buffer.byteLength(e.data, "base64") / 48; received += ms;
    const late = Date.now() - playEnd; if (playEnd && late > 0 && late < 1500) gaps.push(late);
    if (Date.now() > playEnd) audioStart = Date.now();
    playEnd = Math.max(playEnd, Date.now()) + ms;
    heardSinceTurn = true;
    // resposta que começa enquanto a pessoa ainda está a meio da frase
    if (speaking && !speaking.interrupt && offset > 24_000 && !undue.includes(next)) { undue.push(next); log("(!) respondeu a meio da fala"); }
  } else if (e.type === "clear") { if (speaking) stops.push(Date.now() - spokeAt); playEnd = Date.now(); received = e.ms ?? received; log("(voz parada)"); }
  else if (e.type === "transcript") log(e.speaker, "|", e.text);
  else if (e.type === "tool") log("ação", e.name, e.ok ? "ok" : JSON.stringify(e.result));
  else if (e.type !== "state") log(e.type, e.ms ?? e.message ?? "");
  else if (e.state === "LISTENING" || (e.state === "THINKING" && speaking)) log("  [", e.state, "]");
});
ws.on("close", (c, r) => log("ligação fechada", c, String(r)));
// como um microfone: blocos de 40 ms; cada fala começa quando a assistente acaba (ou por cima dela)
let quietSince = Date.now(), done = false;
const mic = setInterval(() => {
  if (ws.readyState !== ws.OPEN) return;
  const now = Date.now();
  ws.send(JSON.stringify({ type: "played", ms: received - Math.max(0, playEnd - now) }));
  const t = turns[next];
  if (!speaking && t && heardSinceTurn && (t.interrupt ? now < playEnd - 500 && now - audioStart > 1200 : now > playEnd + 1300)) {
    speaking = t; offset = 0; spokeAt = now; heardSinceTurn = false; log(`(a falar ${next + 1}${t.interrupt ? ", por cima" : ""})`);
  }
  const chunk = Buffer.alloc(1920);
  if (speaking) {
    speaking.pcm.copy(chunk, 0, offset); offset += 1920;
    if (offset >= speaking.pcm.length) { speaking = null; next++; heardSinceTurn = false; quietSince = now; log("(fim da fala)"); }
  }
  if (!speaking && next >= turns.length && now > playEnd + 6000 && now > quietSince + 9000) done = true;
  ws.send(JSON.stringify({ type: "audio", data: chunk.toString("base64") }));
}, 40);
while (!done && Date.now() - started < 120_000 && ws.readyState !== ws.CLOSED) await new Promise((r) => setTimeout(r, 200));
clearInterval(mic);
if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "stop" }));
await new Promise((r) => setTimeout(r, 2000));
console.log(JSON.stringify({ respostasAMeioDaFala: undue.length, pararAposInterrupcaoMs: stops, contacto: (await getPool().query("select name, phone_e164 from contacts where organization_id=$1", [orgId])).rows }));
const row = (await getPool().query("select c.status, c.metrics - 'providerUsage' metrics, l.theme, l.stage, l.title from calls c left join leads l on l.id=c.lead_id where c.organization_id=$1", [orgId])).rows;
console.log(JSON.stringify(row));
const { analyzeCall } = await import("@emma/core");
const last = (await getPool().query("select id from calls where organization_id=$1", [orgId])).rows[0].id;
await analyzeCall(orgId, last);
console.log("resumo:", JSON.stringify((await getPool().query("select method, data->>'motive' motive, data->>'area' area from call_summaries where call_id=$1", [last])).rows[0]));
console.log("falhas de áudio (ms):", JSON.stringify(gaps.map(Math.round)));
ws.close(); await app.close(); await closePool();
