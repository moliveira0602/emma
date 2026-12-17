import { createHmac, randomUUID } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, getPool, migrate, seedOrganization, signTicket, withOrg } from "@emma/core";
import { buildVoiceServer } from "../src/server.ts";
import { pcm24ToUlaw8, ulawDecode, ulawEncode } from "../src/audio.ts";

// Fornecedor de IA e Twilio são SIMULADOS aqui: valida a ponte, não a qualidade da conversa.
const received: any[] = [];
let provider: WebSocket, ai: WebSocketServer, app: Awaited<ReturnType<typeof buildVoiceServer>>, base: string;
const until = async (fn: () => unknown, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) { const v = await fn(); if (v) return v as any; }
  throw new Error("tempo esgotado");
};
const say = (e: object) => provider.send(JSON.stringify(e));

beforeAll(async () => {
  await migrate(() => {});
  ai = new WebSocketServer({ port: 0 });
  ai.on("connection", (ws) => {
    provider = ws;
    ws.on("message", (raw) => {
      const e = JSON.parse(String(raw));
      received.push(e);
      if (e.type === "session.update") say({ type: "session.updated" });
    });
    say({ type: "session.created" });
  });
  Object.assign(process.env, { OPENAI_REALTIME_URL: `ws://127.0.0.1:${(ai.address() as any).port}`, EMMA_OPENAI_API_KEY: "test-only" });
  app = await buildVoiceServer();
  await app.listen({ port: 0 });
  base = `127.0.0.1:${(app.server.address() as any).port}`;
});
afterAll(async () => { await app.close(); ai.close(); await closePool(); });

async function org() {
  const id = randomUUID();
  await withOrg(id, async (db) => {
    await db.query("insert into organizations(id,name) values($1,'Voz')", [id]);
    await seedOrganization(db, id, "Voz", "advocacia");
  });
  return id;
}

describe("ponte de voz", () => {
  it("conversa, interrompe, executa uma ação e fecha a chamada", async () => {
    const orgId = await org();
    const ws = new WebSocket(`ws://${base}/browser?ticket=${signTicket({ kind: "simulator", orgId, from: "+351910000099" }, 60)}`);
    const client: any[] = [];
    ws.on("message", (m) => client.push(JSON.parse(String(m))));
    await until(() => received.find((e) => e.type === "response.create"));
    const update = received.find((e) => e.type === "session.update");
    expect(update.session.audio.output.format).toEqual({ type: "audio/pcm", rate: 24000 });
    expect(update.session.tools.map((t: any) => t.name)).toContain("create_lead");

    // 1 s de áudio da assistente, de que o interlocutor só ouve 300 ms antes de interromper
    say({ type: "response.output_audio.delta", item_id: "item_1", delta: Buffer.alloc(48_000).toString("base64") });
    await until(() => client.find((e) => e.type === "audio"));
    ws.send(JSON.stringify({ type: "played", ms: 300 }));
    await new Promise((r) => setTimeout(r, 80));
    say({ type: "input_audio_buffer.speech_started" });
    await until(() => client.find((e) => e.type === "clear"));
    const cut = await until(() => received.find((e) => e.type === "conversation.item.truncate"));
    expect(cut).toMatchObject({ item_id: "item_1", audio_end_ms: 300 });

    say({ type: "conversation.item.input_audio_transcription.completed", transcript: "Fui despedido ontem." });
    say({ type: "response.function_call_arguments.done", call_id: "c1", name: "create_lead", arguments: JSON.stringify({ description: "Despedimento ontem" }) });
    say({ type: "response.done", response: {} });
    const out = await until(() => received.find((e) => e.item?.type === "function_call_output"));
    expect(JSON.parse(out.item.output)).toMatchObject({ ok: true });

    ws.send(JSON.stringify({ type: "stop" }));
    const row = await until(async () => (await getPool().query("select c.status, c.metrics, l.theme from calls c join leads l on l.id=c.lead_id where c.organization_id=$1 and c.status='completed'", [orgId])).rows[0]);
    expect(row.theme).toBe("Direito do Trabalho");
    expect(row.metrics.interruptions).toBe(1);
  });

  it("faz o mesmo percurso com a Gemini Live", async () => {
    Object.assign(process.env, { GEMINI_LIVE_URL: `ws://127.0.0.1:${(ai.address() as any).port}`, EMMA_GEMINI_API_KEY: "test-only" });
    const orgId = await org();
    received.length = 0;
    const ws = new WebSocket(`ws://${base}/browser?ticket=${signTicket({ kind: "simulator", orgId, from: "+351910000088", engine: "gemini" }, 60)}`);
    const client: any[] = [];
    ws.on("message", (m) => client.push(JSON.parse(String(m))));
    const setup = (await until(() => received.find((e) => e.setup))).setup;
    expect(setup.model).toBe("models/gemini-4-live");
    expect(setup.generationConfig.speechConfig).toMatchObject({ languageCode: "pt-PT", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } });
    const behaviour = Object.fromEntries(setup.tools[0].functionDeclarations.map((f: any) => [f.name, f.behavior]));
    expect(behaviour).toMatchObject({ create_lead: "NON_BLOCKING", create_appointment: "BLOCKING", transfer_call: "BLOCKING" });
    say({ setupComplete: {} });
    await until(() => received.find((e) => e.realtimeInput?.text));

    say({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: Buffer.alloc(48_000).toString("base64") } }] } } });
    await until(() => client.find((e) => e.type === "audio"));
    ws.send(JSON.stringify({ type: "played", ms: 200 }));
    await new Promise((r) => setTimeout(r, 80));
    say({ serverContent: { inputTranscription: { text: "Quero tratar " } } });
    say({ serverContent: { inputTranscription: { text: "do divórcio." } } });
    say({ serverContent: { interrupted: true } });
    await until(() => client.find((e) => e.type === "clear"));
    say({ toolCall: { functionCalls: [{ id: "f1", name: "create_lead", args: { description: "Divórcio" } }] } });
    const reply = await until(() => received.find((e) => e.toolResponse));
    expect(reply.toolResponse.functionResponses[0]).toMatchObject({ id: "f1", name: "create_lead", response: { ok: true }, scheduling: "SILENT" });
    // fala que fica por fechar quando se desliga também tem de ficar guardada
    say({ serverContent: { inputTranscription: { text: "Obrigado, adeus." } } });
    await new Promise((r) => setTimeout(r, 80));
    ws.send(JSON.stringify({ type: "stop" }));
    const row = await until(async () => (await getPool().query("select c.id, c.metrics, l.theme from calls c join leads l on l.id=c.lead_id where c.organization_id=$1 and c.status='completed'", [orgId])).rows[0]);
    expect(row.theme).toBe("Direito da Família");
    expect(row.metrics).toMatchObject({ engine: "gemini", interruptions: 1 });
    const lines = (await getPool().query("select text from call_transcripts where call_id=$1 order by at, id", [row.id])).rows.map((r) => r.text);
    expect(lines).toEqual(["Quero tratar do divórcio.", "Obrigado, adeus."]);
  });

  it("converte o áudio entre a Gemini e a telefonia", () => {
    for (const s of [0, 100, -100, 1000, -8000, 30000]) expect(Math.abs(ulawDecode(ulawEncode(s)) - s)).toBeLessThanOrEqual(Math.abs(s) * 0.05 + 8);
    const rest = { bytes: Buffer.alloc(0) };
    const out = [1000, 3800].map((n) => Buffer.from(pcm24ToUlaw8(Buffer.alloc(n).toString("base64"), rest), "base64").length);
    expect(out[0] + out[1]).toBe(800); // 4800 bytes a 24 kHz = 100 ms = 800 amostras a 8 kHz
  });

  it("recusa um bilhete inválido e um webhook sem assinatura", async () => {
    const ws = new WebSocket(`ws://${base}/browser?ticket=falso`);
    const code = await new Promise((r) => ws.on("close", r));
    expect(code).toBe(4001);
    const res = await app.inject({ method: "POST", url: "/twilio/incoming", payload: "To=%2B351300000000", headers: { "content-type": "application/x-www-form-urlencoded" } });
    expect(res.statusCode).toBe(403);
  });

  it("webhook assinado sem assistente publicada encaminha para o número humano", async () => {
    const orgId = await org();
    await getPool().query("insert into phone_numbers(organization_id,e164,fallback_e164) values($1,'+351300000123','+351210000000')", [orgId]);
    Object.assign(process.env, { TWILIO_AUTH_TOKEN: "tok", PUBLIC_VOICE_URL: "https://voz.example.test" });
    const body = { CallSid: "CA1", From: "+351910000002", To: "+351300000123" };
    const data = "https://voz.example.test/twilio/incoming" + Object.entries(body).sort().map(([k, v]) => k + v).join("");
    const res = await app.inject({ method: "POST", url: "/twilio/incoming", payload: new URLSearchParams(body).toString(),
      headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": createHmac("sha1", "tok").update(data).digest("base64") } });
    expect(res.body).toContain("<Dial>+351210000000</Dial>");
  });
});
