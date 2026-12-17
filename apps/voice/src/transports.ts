import type { WebSocket } from "ws";
import { signTicket } from "@emma/core";
import type { Transport } from "./bridge.ts";

export const xml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const send = (ws: WebSocket, m: unknown) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };

export function twilioTransport(ws: WebSocket, streamSid: string, callSid: string, publicUrl: string, fallback: string | null) {
  let sent = 0, played = 0;
  async function redirect(twiml: string) {
    const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
    if (!sid || !token) throw new Error("Twilio sem credenciais");
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls/${callSid}.json`, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ Twiml: `<Response>${twiml}</Response>` }),
    });
    if (!res.ok) throw new Error(`Twilio respondeu ${res.status}`);
  }
  return {
    format: { type: "audio/pcmu" as const }, bytesPerMs: 8,
    sendAudio(payload: string, ms: number) {
      sent += ms;
      send(ws, { event: "media", streamSid, media: { payload } });
      send(ws, { event: "mark", streamSid, mark: { name: String(Math.round(sent)) } });
    },
    onMark(name: string) { played = Math.max(played, Number(name) || 0); },
    clear() { sent = played; send(ws, { event: "clear", streamSid }); },
    playedMs: () => played,
    async transfer(to: string, whisper: string) {
      const url = `${publicUrl}/twilio/whisper?t=${signTicket({ kind: "whisper", text: whisper }, 600)}`;
      await redirect(`<Dial timeout="25"><Number url="${xml(url)}">${xml(to)}</Number></Dial><Say language="pt-PT">Não foi possível completar a transferência. Entraremos em contacto. Obrigada.</Say>`);
      return { ok: true };
    },
    hangup() { ws.close(); },
    fail() {
      void redirect(fallback ? `<Dial>${xml(fallback)}</Dial>` : `<Say language="pt-PT">Ocorreu uma falha técnica. Por favor volte a ligar.</Say><Hangup/>`)
        .catch((e) => console.error(e.message)).finally(() => ws.close());
    },
  } satisfies Transport & { onMark(n: string): void };
}

export function browserTransport(ws: WebSocket) {
  let sent = 0, played = 0;
  return {
    format: { type: "audio/pcm" as const, rate: 24000 as const }, bytesPerMs: 48,
    sendAudio(data: string, ms: number) { sent += ms; send(ws, { type: "audio", data }); },
    onPlayed(ms: number) { if (Number.isFinite(ms)) played = Math.min(sent, Math.max(played, ms)); },
    clear() { sent = played; send(ws, { type: "clear", ms: played }); },
    playedMs: () => played,
    async transfer() {
      return { ok: true, simulated: true, instruction: "Simulação: diga que numa chamada real a transferência seria feita agora. Nada foi transferido." };
    },
    hangup() { send(ws, { type: "hangup" }); },
    fail() { send(ws, { type: "error", message: "Perdeu-se a ligação ao fornecedor de voz." }); ws.close(); },
    event(e: Record<string, unknown>) { send(ws, e); },
  } satisfies Transport & { onPlayed(n: number): void };
}
