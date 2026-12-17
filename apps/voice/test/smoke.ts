// Teste manual de uma chamada contra o fornecedor REAL (gasta créditos). Uso: tsx apps/voice/test/smoke.ts <motor> <open|closed> <fala.wav>...
// Um nome começado por "!" é dito por cima da assistente (interrupção).
import { analyzeCall, closePool, getPool, migrate } from "@emma/core";
import { buildVoiceServer } from "../src/server.ts";
import { converse } from "./harness.ts";

const [engine = "gemini", hours = "open", ...files] = process.argv.slice(2);
await migrate(() => {});
const app = await buildVoiceServer();
await app.listen({ port: 0 });
const r = await converse((app.server.address() as any).port, { engine, hours, log: console.log, turns: files.map((f) => ({ file: f.replace(/^!/, ""), interrupt: f.startsWith("!") })) });
console.log(JSON.stringify({ respostasAMeioDaFala: r.cuts.length, pararAposInterrupcaoMs: r.stops, contacto: r.contact, chamada: r.call, falhasDeAudioMs: r.gaps }));
await analyzeCall(r.orgId, r.call.id);
console.log("resumo:", JSON.stringify((await getPool().query("select method, data->>'motive' motive, data->>'area' area from call_summaries where call_id=$1", [r.call.id])).rows[0]));
await app.close(); await closePool();
