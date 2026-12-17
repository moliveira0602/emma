import { randomUUID } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, getPool, migrate, seedOrganization, signTicket, withOrg } from "@emma/core";
import { buildVoiceServer } from "../src/server.ts";

// Gemini SIMULADA: testa estados, turnos, interrupções e recuperação, não a qualidade da voz.
let ai: WebSocketServer, app: Awaited<ReturnType<typeof buildVoiceServer>>, base: string;
let provider: WebSocket, connections = 0, received: any[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (fn: () => unknown, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const v = await fn(); if (v) return v as any; }
  throw new Error("tempo esgotado");
};
const say = (e: object) => provider.send(JSON.stringify(e));
const speech = (ms: number, rms = 3000) => Buffer.from(new Int16Array(ms * 24).fill(rms).buffer).toString("base64");
const answer = (ms: number) => say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: Buffer.alloc(ms * 48).toString("base64") } }] } } });
const texts = () => received.map((e) => e.realtimeInput?.text).filter(Boolean) as string[];

beforeAll(async () => {
  await migrate(() => {});
  ai = new WebSocketServer({ port: 0 });
  ai.on("connection", (ws) => {
    provider = ws; connections++;
    ws.on("message", (raw) => {
      const e = JSON.parse(String(raw));
      received.push(e);
      if (e.setup) say({ setupComplete: {} });
    });
  });
  Object.assign(process.env, { GEMINI_LIVE_URL: `ws://127.0.0.1:${(ai.address() as any).port}`, EMMA_GEMINI_API_KEY: "test-only",
    TURN_SILENCE_MS: "200", TURN_SILENCE_HESITANT_MS: "600", TURN_SILENCE_DICTATION_MS: "800", REPLY_TIMEOUT_MS: "600", SILENCE_CHECK_MS: "700" });
  app = await buildVoiceServer();
  await app.listen({ port: 0 });
  base = `127.0.0.1:${(app.server.address() as any).port}`;
});
afterAll(async () => {
  for (const k of ["TURN_SILENCE_MS", "TURN_SILENCE_HESITANT_MS", "TURN_SILENCE_DICTATION_MS", "REPLY_TIMEOUT_MS", "SILENCE_CHECK_MS"]) delete process.env[k];
  await app.close(); ai.close(); await closePool();
});

async function open() {
  const orgId = randomUUID();
  await withOrg(orgId, async (db) => {
    await db.query("insert into organizations(id,name) values($1,'Conversa')", [orgId]);
    await seedOrganization(db, orgId, "Conversa", "advocacia");
  });
  received = []; connections = 0;
  const ws = new WebSocket(`ws://${base}/browser?ticket=${signTicket({ kind: "simulator", orgId, from: "+351910000055", engine: "gemini" }, 60)}`);
  const client: any[] = [];
  ws.on("message", (m) => client.push(JSON.parse(String(m))));
  await until(() => texts().length);
  /** áudio do interlocutor em blocos de 40 ms, ao ritmo real */
  const mic = async (ms: number, rms = 3000) => { for (let t = 0; t < ms; t += 40) { ws.send(JSON.stringify({ type: "audio", data: speech(40, rms) })); await sleep(40); } };
  const played = (ms: number) => ws.send(JSON.stringify({ type: "played", ms }));
  const states = () => client.filter((e) => e.type === "state").map((e) => e.state);
  const stop = async () => { ws.send(JSON.stringify({ type: "stop" })); return until(async () => (await getPool().query("select metrics, status from calls where organization_id=$1 and status='completed'", [orgId])).rows[0]); };
  return { ws, client, mic, played, states, stop, orgId };
}
const activity = (key: "activityStart" | "activityEnd") => received.filter((e) => e.realtimeInput?.[key]).length;

describe("conversa", () => {
  it("marca o turno só quando a pessoa acaba, mesmo com pausas, e conta o corte se falar logo a seguir", async () => {
    const c = await open();
    answer(200); await sleep(60); c.played(200);
    await c.mic(400); await c.mic(120, 0); await c.mic(400);
    expect(activity("activityStart")).toBe(1);
    expect(activity("activityEnd")).toBe(0);
    await c.mic(400, 0);
    await until(() => activity("activityEnd") === 1);
    await c.mic(200);
    expect(activity("activityStart")).toBe(2);
    const row = await c.stop();
    expect(row.metrics.prematureCuts).toBe(1);
  });

  it("aguenta interrupções sucessivas, descarta o áudio antigo e continua a conversar", async () => {
    const c = await open();
    for (let i = 0; i < 3; i++) {
      answer(2000);
      await until(() => c.client.filter((e) => e.type === "audio").length > i);
      await c.mic(400);
      await until(() => c.client.filter((e) => e.type === "clear").length === i + 1);
      const before = c.client.filter((e) => e.type === "audio").length;
      answer(500); // resto da resposta cancelada que ainda vinha a caminho
      await sleep(100);
      expect(c.client.filter((e) => e.type === "audio").length).toBe(before);
      say({ serverContent: { interrupted: true } });
      await c.mic(800, 0);
    }
    expect(c.states()).toContain("INTERRUPTED");
    const row = await c.stop();
    expect(row.metrics.interruptions).toBe(3);
  });

  it("se a resposta não vier, pede-a; se continuar sem vir, restabelece a ligação", async () => {
    const c = await open();
    say({ serverContent: { outputTranscription: { text: "Então, conte lá." } } });
    answer(200); say({ serverContent: { turnComplete: true } }); await sleep(60); c.played(200);
    await c.mic(400); await c.mic(400, 0);
    await until(() => texts().some((t) => t.includes("Ainda não respondeste")));
    await until(() => connections === 2, 6000);
    await until(() => texts().some((t) => t.includes("restabelecida")));
    answer(200);
    await until(() => c.client.filter((e) => e.type === "audio").length === 2);
    expect((await c.stop()).metrics.recoveries).toBe(1);
  }, 15_000);

  it("sobrevive à queda da ligação ao motor", async () => {
    const c = await open();
    provider.terminate();
    await until(() => connections === 2);
    await until(() => texts().filter(Boolean).length === 2);
    expect(c.ws.readyState).toBe(c.ws.OPEN);
    expect((await c.stop()).metrics.recoveries).toBe(1);
  });

  it("em silêncio pergunta duas vezes, despede-se e só então desliga", async () => {
    const c = await open();
    for (let n = 1; n <= 3; n++) {
      answer(200);
      await until(() => c.client.filter((e) => e.type === "audio").length === n);
      c.played(n * 200);
      await until(() => texts().filter((t) => /silêncio|sem responder/.test(t)).length === n, 5000);
    }
    expect(texts().at(-1)).toContain("Despede-te");
    await until(() => c.client.some((e) => e.type === "hangup"), 9000);
  }, 25_000);

  it("pedir o fim e voltar a falar cancela o desligar; um erro de dados não bloqueia", async () => {
    const c = await open();
    answer(2000); // despedida ainda a tocar
    await until(() => c.client.some((e) => e.type === "audio"));
    say({ toolCall: { functionCalls: [{ id: "a", name: "create_contact", args: { phone: "92" } }] } });
    const bad = await until(() => received.find((e) => e.toolResponse));
    expect(bad.toolResponse.functionResponses[0].response).toMatchObject({ error: "VALIDATION_ERROR", invalid_fields: [{ field: "phone" }] });
    say({ toolCall: { functionCalls: [{ id: "b", name: "end_call", args: {} }] } });
    await sleep(600);
    await c.mic(400); // afinal ainda tem uma pergunta
    await sleep(600);
    expect(c.client.some((e) => e.type === "hangup")).toBe(false);
    expect(c.ws.readyState).toBe(c.ws.OPEN);
    await c.stop();
  }, 15_000);
});
