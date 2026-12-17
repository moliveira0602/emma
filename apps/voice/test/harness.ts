// Uma chamada simulada contra o fornecedor de voz REAL (gasta créditos), com áudio gravado no papel de quem liga.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import WebSocket from "ws";
import { getPool, seedOrganization, signTicket, withOrg } from "@emma/core";
import { configureStudio441 } from "../../../infra/clientes/studio441.ts";

/** `file` é um WAV PCM16 mono a 24 kHz; `interrupt` diz a fala por cima da assistente. */
export type Turn = { file: string; interrupt?: boolean };

export async function converse(port: number, o: { engine?: string; hours?: string; turns: Turn[]; log?: (...a: unknown[]) => void }) {
  const turns = o.turns.map((t) => {
    const wav = readFileSync(t.file);
    return { interrupt: !!t.interrupt, pcm: wav.subarray(wav.indexOf("data") + 8) };
  });
  const orgId = randomUUID();
  await withOrg(orgId, async (db) => {
    await db.query("insert into organizations(id,name) values($1,'Studio 4:41')", [orgId]);
    await seedOrganization(db, orgId, "Studio 4:41");
  });
  await configureStudio441(orgId);
  const ticket = signTicket({ kind: "simulator", orgId, from: "+351900000077", engine: o.engine ?? "gemini", hours: o.hours ?? "open" }, 60);
  const ws = new WebSocket(`ws://127.0.0.1:${port}/browser?ticket=${ticket}`);
  let received = 0, playEnd = 0;
  const started = Date.now();
  const log = (...a: unknown[]) => o.log?.(`${((Date.now() - started) / 1000).toFixed(1)}s`, ...a);
  let speaking: (typeof turns)[number] | null = null, next = 0, offset = 0, heardSinceTurn = false, spokeAt = 0, audioStart = 0;
  const cuts: number[] = [], stops: number[] = [], gaps: number[] = [], errors: string[] = [], tools: string[] = [];
  const lines: { speaker: string; text: string }[] = [];
  ws.on("message", (raw) => {
    const e = JSON.parse(String(raw));
    if (e.type === "audio") {
      const ms = Buffer.byteLength(e.data, "base64") / 48; received += ms;
      const late = Date.now() - playEnd; if (playEnd && late > 0 && late < 1500) gaps.push(late);
      if (Date.now() > playEnd) audioStart = Date.now();
      playEnd = Math.max(playEnd, Date.now()) + ms;
      heardSinceTurn = true;
      // resposta que começa enquanto a pessoa ainda está a meio da frase
      if (speaking && !speaking.interrupt && offset > 24_000 && !cuts.includes(next)) { cuts.push(next); log("(!) respondeu a meio da fala"); }
    } else if (e.type === "clear") { if (speaking) stops.push(Date.now() - spokeAt); playEnd = Date.now(); received = e.ms ?? received; log("(voz parada)"); }
    else if (e.type === "transcript") { lines.push({ speaker: e.speaker, text: e.text }); log(e.speaker, "|", e.text); }
    else if (e.type === "tool") { tools.push(`${e.name}:${e.ok ? "ok" : "falhou"}`); log("ação", e.name, e.ok ? "ok" : JSON.stringify(e.result)); }
    else if (e.type === "error") { errors.push(String(e.message)); log("erro", e.message); }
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
    // uma interrupção que perdeu a vez (resposta curta) é dita logo a seguir
    if (!speaking && t?.interrupt && heardSinceTurn && now > playEnd + 1300) t.interrupt = false;
    const chunk = Buffer.alloc(1920);
    if (speaking) {
      speaking.pcm.copy(chunk, 0, offset); offset += 1920;
      if (offset >= speaking.pcm.length) { speaking = null; next++; heardSinceTurn = false; quietSince = now; log("(fim da fala)"); }
    }
    if (!speaking && next >= turns.length && now > playEnd + 6000 && now > quietSince + 9000) done = true;
    ws.send(JSON.stringify({ type: "audio", data: chunk.toString("base64") }));
  }, 40);
  while (!done && Date.now() - started < 180_000 && ws.readyState !== ws.CLOSED) await new Promise((r) => setTimeout(r, 200));
  clearInterval(mic);
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "stop" }));
  await new Promise((r) => setTimeout(r, 2500));
  ws.close();
  const call = (await getPool().query("select id, status, metrics - 'providerUsage' metrics from calls where organization_id=$1", [orgId])).rows[0];
  const contact = (await getPool().query("select name, phone_e164, email from contacts where organization_id=$1 order by updated_at desc limit 1", [orgId])).rows[0];
  return { orgId, call, contact, lines, tools, cuts, stops, gaps: gaps.map(Math.round), errors, turnsSaid: next };
}
