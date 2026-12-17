import Fastify from "fastify";
import formbody from "@fastify/formbody";
import { createHmac, timingSafeEqual } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { buildSession, engine, ENGINE_IDS, findOrgByNumber, GEMINI_VOICES, isOpenNow, listEngines, liveEngine, readTicket, signTicket, startCall, withOrg, type EngineId } from "@emma/core";
import { Bridge } from "./bridge.ts";
import { browserTransport, twilioTransport, xml } from "./transports.ts";

/** As vozes têm nomes diferentes em cada fornecedor. */
function forEngine<T extends { voice: string }>(session: T, id: EngineId, voice?: string): T {
  if (id !== "gemini") return session;
  return { ...session, voice: GEMINI_VOICES.find((v) => v === (voice || process.env.GEMINI_VOICE)) ?? "Kore" };
}

export async function buildVoiceServer() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL || "info", redact: ["req.headers.authorization", "req.headers.cookie"],
    serializers: { req: (r) => ({ method: r.method, path: r.url.split("?")[0] }) } } });
  await app.register(formbody);
  const publicUrl = () => (process.env.PUBLIC_VOICE_URL || "").replace(/\/$/, "");

  const signed = (url: string, body: Record<string, string>, given?: string) => {
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!token || !publicUrl() || !given) return false;
    const data = publicUrl() + url + Object.keys(body).sort().map((k) => k + body[k]).join("");
    const good = createHmac("sha1", token).update(data).digest("base64");
    return good.length === given.length && timingSafeEqual(Buffer.from(good), Buffer.from(given));
  };
  const reply = (res: any, inner: string) => res.type("text/xml").send(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`);

  app.get("/health", async () => ({
    ok: true, voiceProvider: !!engine(liveEngine()).key, engines: listEngines().filter((e) => e.available).map((e) => e.id),
    telephony: !!(process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_ACCOUNT_SID && publicUrl()),
  }));

  app.post<{ Body: Record<string, string> }>("/twilio/incoming", async (req, res) => {
    if (!signed(req.url, req.body, req.headers["x-twilio-signature"] as string)) return res.code(403).send();
    const { To, From, CallSid } = req.body;
    const route = await findOrgByNumber(To);
    if (!route) return reply(res, `<Say language="pt-PT">Este número não está configurado.</Say><Hangup/>`);
    const human = route.fallback_e164
      ? `<Dial>${xml(route.fallback_e164)}</Dial>`
      : `<Say language="pt-PT">De momento não conseguimos atender. Por favor ligue mais tarde.</Say><Hangup/>`;
    const info = await withOrg(route.organization_id, async (db) => {
      const o = (await db.query("select o.timezone, a.published_version, (select config->>'answer_mode' from assistant_versions v where v.assistant_id=a.id and v.version=a.published_version) mode from organizations o join assistants a on a.organization_id=o.id")).rows[0];
      return { published: !!o.published_version, skip: o.mode === "after_hours" && (await isOpenNow(db, o.timezone)) };
    });
    if (!engine(liveEngine()).key || !info.published || info.skip) return reply(res, human);
    const ticket = signTicket({ kind: "twilio", orgId: route.organization_id, from: From, to: To, callSid: CallSid }, 120);
    return reply(res, `<Connect><Stream url="${xml(publicUrl().replace(/^http/, "ws"))}/twilio/stream"><Parameter name="ticket" value="${xml(ticket)}"/></Stream></Connect>`);
  });

  app.post<{ Body: Record<string, string>; Querystring: { t: string } }>("/twilio/whisper", async (req, res) => {
    const data = readTicket<{ kind: string; text: string }>(req.query.t ?? "");
    if (data?.kind !== "whisper" || !signed(req.url, req.body, req.headers["x-twilio-signature"] as string)) return res.code(403).send();
    return reply(res, `<Say language="pt-PT">Chamada transferida pela assistente. ${xml(data.text)}</Say>`);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });
  app.server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://x");
    const run = url.pathname === "/twilio/stream" ? twilioSocket : url.pathname === "/browser" ? browserSocket : null;
    if (!run) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => run(ws, url));
  });

  function twilioSocket(ws: WebSocket) {
    let bridge: Bridge | null = null, transport: ReturnType<typeof twilioTransport> | null = null, starting = false;
    const timeout = setTimeout(() => { if (!starting) ws.close(); }, 10_000);
    ws.on("message", async (raw) => {
      try {
        const m = JSON.parse(String(raw));
        if (m.event === "start" && !starting) {
          starting = true;
          const t = readTicket<{ kind: string; orgId: string; from: string; to: string; callSid: string }>(m.start.customParameters?.ticket ?? "");
          if (t?.kind !== "twilio" || t.callSid !== m.start.callSid) return ws.close();
          const ctx = await startCall(t.orgId, { environment: "live", transport: "twilio", from: t.from, to: t.to, providerCallId: t.callSid });
          const fallback = (await findOrgByNumber(t.to))?.fallback_e164 ?? null;
          transport = twilioTransport(ws, m.start.streamSid, t.callSid, publicUrl(), fallback);
          const session = await buildSession(t.orgId, ctx.autonomy, ctx.overrides, true);
          bridge = new Bridge(ctx, forEngine(session, liveEngine()), transport, liveEngine());
          if (ws.readyState !== ws.OPEN) await bridge.close("completed");
        } else if (m.event === "media") bridge?.audio(m.media.payload);
        else if (m.event === "mark") transport?.onMark(m.mark.name);
        else if (m.event === "stop") await bridge?.close("completed");
      } catch (e) {
        app.log.error((e as Error).message);
        ws.close();
      }
    });
    ws.on("close", () => { clearTimeout(timeout); void bridge?.close("completed"); });
  }

  async function browserSocket(ws: WebSocket, url: URL) {
    const t = readTicket<{ kind: string; orgId: string; from?: string; engine?: string; voice?: string; hours?: "auto" | "open" | "closed" }>(url.searchParams.get("ticket") ?? "");
    if (t?.kind !== "simulator") return ws.close(4001, "ticket");
    const engineId = ENGINE_IDS.find((x) => x === t.engine) ?? liveEngine();
    if (!engine(engineId).key) return ws.close(4002, "sem_fornecedor");
    let bridge: Bridge | null = null, gone = false;
    const transport = browserTransport(ws);
    ws.on("message", (raw) => {
      try {
        const m = JSON.parse(String(raw));
        if (m.type === "audio") bridge?.audio(m.data);
        else if (m.type === "played") transport.onPlayed(Number(m.ms));
        else if (m.type === "underrun") bridge?.underrun();
        else if (m.type === "stop") void bridge?.close("completed").then(() => ws.close());
      } catch { ws.close(); }
    });
    ws.on("close", () => { gone = true; void bridge?.close("completed"); });
    try {
      const ctx = await startCall(t.orgId, { environment: "test", transport: "browser", from: t.from });
      bridge = new Bridge(ctx, forEngine(await buildSession(t.orgId, ctx.autonomy, ctx.overrides, false, t.hours ?? "auto"), engineId, t.voice), transport, engineId);
      if (gone) await bridge.close("completed");
    } catch (e) {
      app.log.error((e as Error).message);
      ws.close(1011);
    }
  }
  return app;
}

if (process.argv[1]?.endsWith("server.ts")) {
  const app = await buildVoiceServer();
  await app.listen({ port: Number(process.env.VOICE_PORT || 3472), host: process.env.HOST || "127.0.0.1" });
}
