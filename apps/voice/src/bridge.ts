import WebSocket from "ws";
import { addEvent, addTranscript, endCall, engine, executeTool, type CallContext, type Effect, type EngineId, type ToolResult } from "@emma/core";
import { loudness } from "./audio.ts";
import { createProvider, type Format, type Provider, type ProviderEvent, type SessionConfig, type ToolCall, type ToolOutput } from "./providers.ts";
import { patience, TurnDetector, turnSettings } from "./turns.ts";

export interface Transport {
  format: Format;
  bytesPerMs: number;
  /** true: o áudio não passa por nós (SIP); sabe-se o que se ouve pelos eventos do fornecedor */
  remote?: boolean;
  sendAudio(base64: string, ms: number): void;
  clear(): void;
  /** milissegundos de áudio da assistente que o interlocutor já ouviu (acumulado) */
  playedMs(): number;
  transfer(to: string, whisper: string): Promise<ToolResult>;
  hangup(): void;
  fail(): void;
  event?(e: Record<string, unknown>): void;
}
export type { SessionConfig };

export type State = "LISTENING" | "THINKING" | "SPEAKING" | "INTERRUPTED" | "TOOL_EXECUTION" | "WAITING_FOR_INPUT" | "RECOVERING" | "TRANSFERRING" | "CALL_ENDED";

const DICTATION = /\b(n[uú]mero|telefone|telem[oó]vel|contacto|nome|chama|apelido|e-?mail|soletr\w*|number|phone|name|spell|correo|nombre|courriel)\b/i;
const WAIT_PLEASE = /(deixe[- ]?me (pensar|ver|procurar)|vou (ver|procurar|buscar)|um momento|um segundo|s[oó] um instante|aguarde|espere|let me (think|see|check|find)|one moment|hold on|d[eé]jame|un momento)/i;
// «até já» fica de fora: diz-se a quem vai esperar
const FAREWELL = /(\b(at[eé] (breve|logo|amanh[aã]|à pr[oó]xima|uma pr[oó]xima)|adeus|goodbye|bye[- ]?bye|hasta (luego|pronto)|au revoir))[\s.!…»"']*$/i;
const HOLD_ON = /(um instante|um momento|um segundo|aguarde|let me (check|see)|one moment|un momento)/i;
// anunciar o que está a fazer soa a sistema: corta-se e pede-se outra resposta
const NARRATION = /\b(vou|deixe-me|deixa-me|estou a)( s[oó]| j[aá])? (registar|guardar|anotar|apontar|organizar|criar|concluir|tomar nota|gravar|soletrar|atualizar|associar|tratar d|fechar|ajustar|confirmar os dados|verificar|avançar|continuar|ser breve|pensar|deixar (isto|isso|tudo) (registad|anotad))|\bum instante enquanto\b|\benquanto (organizo|registo|guardo|trato)\b/i;
const PREFIX_MS = 300;

export class Bridge {
  private ws!: WebSocket;
  private provider!: Provider;
  private ready = false;
  private closed = false;
  private retries = 0;
  private sentMs = 0;
  private item: { id: string; startMs: number; ms: number } | null = null;
  private dropItem: string | null = null;
  private remoteSpeaking = false;
  private history: string[] = [];
  private lastAssistant = "";
  private lastCaller = "";
  private pending: Promise<unknown> = Promise.resolve();
  private cancelled = new Set<string>();
  private maxTimer: NodeJS.Timeout;
  private ticker: NodeJS.Timeout;

  private state: State = "RECOVERING";
  private since = Date.now();
  private nudged = false;
  private quickNudge = false;
  private silenceChecks = 0;
  private hangupAfter = false;
  private heard = 0;
  private holdSaidAt = 0;
  private narrationCuts = 0;
  private retryAfterCancel = false;
  private cutItems = new Set<string>();
  private detector = new TurnDetector();
  private settings = turnSettings();
  private prefix: { data: string; ms: number }[] = [];
  private turnEndedAt = 0;
  private bonus = 0;
  private debugLast = "";

  private lastVoiceAt = 0;
  private awaitingReply = false;
  private latencies: number[] = [];
  // para saber onde pesa cada resposta: espera pelo fim de turno, ações e modelo
  private split: { wait: number; action: number; model: number }[] = [];
  private turnClosedAt = 0;
  private actionMs = 0;
  private actionSince = 0;
  private interruptions = 0;
  private prematureCuts = 0;
  private recoveries = 0;
  private toolCalls = 0;
  private toolFailures = 0;
  private underruns = 0;
  private usage: unknown[] = [];

  private readonly limits = {
    reply: Number(process.env.REPLY_TIMEOUT_MS) || 6000,
    silence: Number(process.env.SILENCE_CHECK_MS) || 10_000,
    waiting: Number(process.env.SILENCE_WAITING_MS) || 35_000,
  };

  constructor(private ctx: CallContext, private config: SessionConfig, private out: Transport, private engineId: EngineId = "openai",
    private options: { provider?: () => Provider; maxMinutes?: number; onClosed?: () => void } = {}) {
    this.maxTimer = setTimeout(() => { this.out.hangup(); void this.close("completed"); }, (options.maxMinutes ?? Number(process.env.MAX_CALL_MINUTES || 20)) * 60_000);
    this.ticker = setInterval(() => this.tick(), 200);
    this.connect();
  }

  private set(state: State) {
    if (this.state === state || this.state === "CALL_ENDED") return;
    this.state = state;
    this.since = Date.now();
    this.out.event?.({ type: "state", state });
  }

  private connect() {
    this.ready = false;
    this.set("RECOVERING");
    this.since = Date.now();
    this.provider = this.options.provider?.() ?? createProvider(this.engineId, this.config, this.out.format);
    const ws = (this.ws = new WebSocket(this.provider.url, { headers: this.provider.headers }));
    ws.on("open", () => { if (this.out.remote) console.log(`sip ${this.ctx.callId.slice(0, 8)} canal aberto`); const hello = this.provider.hello(); if (hello) this.send(hello); });
    ws.on("message", (raw) => {
      if (ws !== this.ws) return;
      try {
        const message = JSON.parse(String(raw));
        // só o tipo de cada evento, na primeira vez: nunca o conteúdo da conversa
        if (!seen.has(message.type)) { seen.add(message.type); trace(`evento ${message.type}${message.error ? ` ${message.error.code} ${message.error.message}` : ""}`); }
        for (const e of this.provider.parse(message)) this.onEvent(e);
      } catch (e) { console.error("voz:", (e as Error).message); }
    });
    ws.on("error", (e) => console.error("fornecedor de voz:", e.message));
    // em SIP, a chamada já não existir quer dizer que a pessoa desligou
    const trace = (what: string) => {
      if (!this.out.remote || process.env.LOG_LEVEL === "silent") return;
      console.log(`sip ${this.ctx.callId.slice(0, 8)} +${Date.now() - opened}ms ${what}`);
    };
    const opened = Date.now(), seen = new Set<string>();
    if (this.out.remote) ws.on("unexpected-response", (_req, res) => {
      if (ws !== this.ws) return;
      let why = "";
      res.on("data", (d) => (why += d));
      res.on("end", () => trace(`canal recusado ${res.statusCode} ${why.replace(/\s+/g, " ").slice(0, 300)}`));
      trace(`canal recusado ${res.statusCode}`);
      if (res.statusCode === 404) void this.close("completed"); else this.recover(`recusado (${res.statusCode})`);
      ws.terminate();
    });
    ws.on("close", (code, reason) => {
      trace(`canal fechado ${code} ${String(reason).slice(0, 200)}`);
      if (this.closed || ws !== this.ws) return;
      if (this.out.remote && (code === 1000 || code === 1005)) { if (this.state !== "TRANSFERRING") void this.close("completed"); return; }
      console.error("fornecedor de voz desligou:", code, String(reason).slice(0, 200));
      this.recover(`ligação fechada (${code})`);
    });
  }

  /** abandona a ligação atual e abre outra, levando a conversa até aqui */
  private recover(reason: string) {
    if (this.closed) return;
    this.item = null;
    this.queue(() => addEvent(this.ctx, "provider_disconnected", { retry: this.retries, reason }));
    const old = this.ws;
    if (this.retries++ >= 2) { this.out.fail(); void this.close("failed"); return; }
    this.recoveries++;
    for (const e of this.provider.flush()) this.onEvent(e);
    this.connect();
    old.terminate();
  }

  private send(m: unknown) {
    if (m && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  /** escritas e ferramentas por ordem de chegada; o áudio não espera por elas */
  private queue(fn: () => Promise<unknown>) {
    this.pending = this.pending.then(fn).catch((e) => console.error("voz:", e.message));
  }

  underrun() { this.underruns++; }

  private playing() { return this.out.remote ? this.remoteSpeaking : this.out.playedMs() < this.sentMs - 50; }

  /** áudio do interlocutor */
  audio(base64: string) {
    if (!this.ready) return;
    const ulaw = this.out.format.type === "audio/pcmu";
    const rms = loudness(base64, ulaw);
    const ms = Buffer.byteLength(base64, "base64") / this.out.bytesPerMs;
    const change = this.detector.push(rms, ms, this.playing(), () => {
      const partial = this.provider.partial();
      const wait = patience({ assistant: partial.assistant || this.lastAssistant, caller: partial.caller, voicedMs: this.detector.voicedMs }, this.settings, this.bonus);
      if (process.env.TURN_DEBUG && `${wait}|${partial.caller}` !== this.debugLast) console.log("turno:", (this.debugLast = `${wait}|${partial.caller}`));
      return wait;
    });
    // medido aqui, e não pelos eventos de cada fornecedor, para os motores serem comparáveis
    if (rms > 700) { this.lastVoiceAt = Date.now(); this.awaitingReply = true; }
    if (change === "start") this.callerStarted();
    if (!this.provider.manual) this.send(this.provider.audio(base64));
    else if (change === "start") {
      this.send(this.provider.activity(true));
      for (const c of [...this.prefix.splice(0), { data: base64, ms }]) this.send(this.provider.audio(c.data));
    } else if (this.detector.speaking || change === "end") this.send(this.provider.audio(base64));
    else {
      // guarda o instante anterior à fala, para não perder a primeira sílaba
      this.prefix.push({ data: base64, ms });
      while (this.prefix.reduce((t, c) => t + c.ms, 0) > PREFIX_MS) this.prefix.shift();
    }
    if (change === "end") {
      this.send(this.provider.activity(false));
      this.turnEndedAt = this.turnClosedAt = Date.now();
      this.actionMs = 0;
      this.nudged = false;
      this.set("THINKING");
    }
  }

  private callerStarted() {
    this.heard++;
    // voltou a falar logo a seguir ao fim do turno: foi cortado; passa a haver mais paciência
    if (this.turnEndedAt && Date.now() - this.turnEndedAt < 1500) {
      this.prematureCuts++;
      this.bonus = Math.min(900, this.bonus + 300);
    }
    this.turnEndedAt = this.turnClosedAt = 0;
    this.silenceChecks = 0;
    this.hangupAfter = false;
    // com deteção própria, cala-se já; com a do fornecedor, espera-se pelo aviso dele
    if (this.provider.manual && this.playing()) this.stopSpeaking();
    this.set("LISTENING");
  }

  private stopSpeaking() {
    const played = this.out.playedMs();
    if (!this.item || played >= this.item.startMs + this.item.ms) return;
    this.interruptions++;
    this.set("INTERRUPTED");
    this.out.clear();
    this.send(this.provider.truncate(this.item.id, Math.max(0, Math.floor(played - this.item.startMs))));
    // o resto desta resposta já não interessa, mesmo que ainda esteja a chegar
    this.dropItem = this.item.id;
    this.sentMs = Math.max(played, 0);
    this.item = null;
    this.out.event?.({ type: "interrupted" });
  }

  private onEvent(e: ProviderEvent) {
    switch (e.type) {
      case "send": this.send(e.message); break;
      case "ready":
        if (this.ready) break;
        this.ready = true;
        this.set("THINKING");
        this.nudged = false;
        // depois de uma religação nunca se repete a saudação já feita
        for (const m of this.provider.start(!this.history.length && this.sentMs ? ["(A saudação já foi feita.)"] : this.history)) this.send(m);
        break;
      case "audio": {
        if (e.itemId === this.dropItem) break;
        const ms = Buffer.byteLength(e.data, "base64") / this.out.bytesPerMs;
        if (this.item?.id !== e.itemId) {
          this.item = { id: e.itemId, startMs: this.sentMs, ms: 0 };
          this.retries = 0;
          if (this.awaitingReply) {
            const total = Date.now() - this.lastVoiceAt;
            this.latencies.push(total);
            this.awaitingReply = false;
            let parts;
            if (this.turnClosedAt >= this.lastVoiceAt) {
              const wait = this.turnClosedAt - this.lastVoiceAt;
              const action = Math.min(total - wait, this.actionMs + (this.actionSince ? Date.now() - this.actionSince : 0));
              this.split.push((parts = { wait, action, model: total - wait - action }));
              this.turnClosedAt = 0;
            }
            this.out.event?.({ type: "latency", ms: total, ...parts });
          }
        }
        this.quickNudge = false;
        this.item.ms += ms;
        this.sentMs += ms;
        if (!this.detector.speaking) this.set("SPEAKING");
        this.out.sendAudio(e.data, ms);
        break;
      }
      case "caller_speech":
        if (e.on) {
          if (this.remoteSpeaking) this.interruptions++;
          this.callerStarted();
        } else {
          this.lastVoiceAt = this.turnEndedAt = this.turnClosedAt = Date.now();
          this.awaitingReply = true;
          this.actionMs = 0;
          this.nudged = false;
          this.set("THINKING");
        }
        break;
      case "speaking":
        this.remoteSpeaking = e.on;
        if (!e.on) { if (this.state === "SPEAKING" || this.state === "THINKING") this.set("WAITING_FOR_INPUT"); break; }
        this.retries = 0;
        this.sentMs = 1;
        this.quickNudge = false;
        // medido desde o fim de fala detetado pelo fornecedor: não é comparável com os outros transportes
        if (this.awaitingReply) { this.latencies.push(Date.now() - this.lastVoiceAt); this.awaitingReply = false; }
        this.set("SPEAKING");
        break;
      case "assistant_partial": {
        // só no início da resposta (onde costuma estar) e se ela não traz ações, para não as perder
        if (e.tools || this.cutItems.has(e.itemId) || this.narrationCuts >= 6 || e.text.length > 120 || !NARRATION.test(e.text) || !this.provider.cancel) break;
        this.cutItems.add(e.itemId);
        this.narrationCuts++;
        this.queue(() => addEvent(this.ctx, "narration_cut", { text: e.text.slice(0, 120) }));
        for (const m of this.provider.cancel(!!this.out.remote)) this.send(m);
        if (!this.out.remote) {
          this.out.clear();
          this.dropItem = e.itemId;
          this.sentMs = this.out.playedMs();
          this.item = null;
        }
        // a nova resposta só pode ser pedida depois de a cancelada terminar
        this.retryAfterCancel = true;
        break;
      }
      case "response_done":
        if (!this.retryAfterCancel) break;
        this.retryAfterCancel = false;
        for (const m of this.provider.nudge("(Não anuncies o que estás a guardar ou a fazer. Diz de novo o que ias dizer à pessoa, curto, sem isso. Se ias usar uma ferramenta, usa-a na mesma, calada.)")) this.send(m);
        break;
      case "barge_in": this.stopSpeaking(); if (!this.provider.manual) this.set("LISTENING"); break;
      case "line": {
        if (!e.text?.trim()) break;
        const text = e.text.trim();
        this.history.push(`${e.speaker === "caller" ? "Interlocutor" : "Assistente"}: ${text}`);
        if (e.speaker === "assistant") {
          this.lastAssistant = text;
          this.holdSaidAt = HOLD_ON.test(text) ? Date.now() : 0;
          // despediu-se sem usar end_call: desliga depois de se ouvir a frase toda, a menos que a pessoa volte a falar
          if (FAREWELL.test(text) && !this.hangupAfter) { this.hangupAfter = true; void this.finishCall(1500); }
          this.send(this.provider.expect(DICTATION.test(text)));
          if (this.out.remote && this.state === "THINKING") this.set("WAITING_FOR_INPUT");
        } else {
          this.lastCaller = text;
          this.ctx.lastCaller = { text, at: Date.now() };
        }
        this.out.event?.({ type: "transcript", speaker: e.speaker, text });
        this.queue(() => addTranscript(this.ctx, e.speaker, text, e.at));
        break;
      }
      case "tools": {
        const since = (this.actionSince ||= Date.now());
        this.queue(() => this.runTools(e.calls).finally(() => {
          if (this.actionSince !== since) return;
          this.actionMs += Date.now() - since;
          this.actionSince = 0;
        }));
        break;
      }
      case "tools_cancelled": for (const id of e.ids) this.cancelled.add(id); break;
      case "usage": if (this.usage.length < 200) this.usage.push(e.usage); break;
      case "error":
        console.error("fornecedor de voz:", e.code, e.message);
        this.queue(() => addEvent(this.ctx, "provider_error", { code: e.code }));
        this.out.event?.({ type: "error", message: e.message });
        break;
    }
  }

  /** vigia a chamada: nada pode ficar parado à espera de um evento que não vem */
  private tick() {
    // à espera da despedida: quem fecha é o finishCall, não a recuperação
    if (this.closed || this.hangupAfter) return;
    const waited = Date.now() - this.since;
    if (this.state === "RECOVERING") { if (waited > 8000) this.recover("sem resposta ao ligar"); return; }
    if ((this.state === "SPEAKING" || this.state === "INTERRUPTED") && !this.playing() && waited > 600) return this.set("WAITING_FOR_INPUT");
    // o cliente deixou de confirmar a reprodução
    if (this.state === "SPEAKING" && waited > 90_000) return this.set("WAITING_FOR_INPUT");
    if (this.state === "THINKING" && !this.playing()) {
      if (waited > this.limits.reply * 2) { this.nudged = false; return this.recover("sem resposta"); }
      if (waited > (this.quickNudge ? Math.min(1800, this.limits.reply) : this.limits.reply) && !this.nudged) {
        this.nudged = true;
        for (const m of this.provider.nudge("(Ainda não respondeste. Responde agora, com naturalidade, ao que a pessoa disse.)")) this.send(m);
      }
      return;
    }
    if (this.state !== "WAITING_FOR_INPUT") return;
    const limit = WAIT_PLEASE.test(this.lastCaller) ? this.limits.waiting : this.limits.silence;
    if (waited < limit) return;
    this.since = Date.now();
    this.silenceChecks++;
    this.queue(() => addEvent(this.ctx, "silence_check", { n: this.silenceChecks }));
    if (this.silenceChecks >= 3) this.hangupAfter = true;
    const text = this.silenceChecks >= 3
      ? "(A pessoa continua sem responder. Despede-te com cordialidade numa frase, dizendo que pode voltar a ligar.)"
      : "(Há um silêncio prolongado. Pergunta com delicadeza, numa frase curta e diferente da anterior, se a pessoa ainda está aí.)";
    this.set("THINKING");
    this.nudged = true;
    for (const m of this.provider.nudge(text)) this.send(m);
    if (this.hangupAfter) void this.finishCall(5000);
  }

  private async finishCall(minimumMs = 0) {
    await new Promise((r) => setTimeout(r, minimumMs));
    await this.drain();
    if (this.closed || !this.hangupAfter) return; // a pessoa voltou a falar
    this.out.hangup();
    setImmediate(() => this.close("completed"));
  }

  private async drain() {
    const until = Date.now() + 30_000;
    while (!this.closed && this.playing() && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  }

  private async runTools(calls: ToolCall[]) {
    let after: Effect | null = null;
    const outputs: ToolOutput[] = [];
    this.set("TOOL_EXECUTION");
    for (const c of calls) {
      let timer!: NodeJS.Timeout;
      let result: ToolResult = await Promise.race([
        executeTool(this.ctx, c.name, c.args),
        new Promise<ToolResult>((r) => { timer = setTimeout(() => r({ ok: false, error: "TEMPORARY_FAILURE", retryable: true, state: "unknown",
          instruction: "Demorou demasiado. Não afirmes que ficou feito; diz que a equipa confirma." }), 10_000); }),
      ]).catch(() => ({ ok: false, error: "TEMPORARY_FAILURE", retryable: true, state: "unknown", instruction: "Não afirmes que ficou feito." })).finally(() => clearTimeout(timer));
      const { effect } = result;
      delete result.effect;
      if (effect?.type === "transfer") {
        this.set("TRANSFERRING");
        await this.drain();
        result = await this.out.transfer(effect.to, effect.whisper).catch(() => ({ ok: false, error: "transferencia_falhou",
          instruction: "A transferência falhou. Informe e registe um pedido de retorno." }));
        await addEvent(this.ctx, "transfer", { ok: result.ok, simulated: result.simulated });
        // fora da fila: close() espera por ela
        if (result.ok && !result.simulated) return void setImmediate(() => this.close("transferred"));
      }
      if (effect?.type === "hangup") after = effect;
      this.toolCalls++;
      if (!result.ok) this.toolFailures++;
      this.out.event?.({ type: "tool", name: c.name, ok: result.ok, result });
      if (!this.cancelled.has(c.id)) outputs.push({ id: c.id, name: c.name, result });
    }
    if (after) {
      this.hangupAfter = true;
      // fora da fila, para as transcrições não ficarem à espera
      void this.finishCall(300);
      return;
    }
    // gravou sem ainda ter respondido: se não falar depressa, pede-se a resposta sem esperar o prazo todo
    this.quickNudge = this.awaitingReply;
    if (!this.detector.speaking) { this.set("THINKING"); this.nudged = false; } else this.set("LISTENING");
    if (!outputs.length) return;
    let messages = this.provider.toolResults(outputs);
    // disse «só um instante»: faz mesmo uma pausa, como quem está a ver o assunto
    if (this.holdSaidAt && Date.now() - this.holdSaidAt < 15_000) {
      this.holdSaidAt = 0;
      const heard = this.heard;
      await this.drain();
      // entre 1,5 e 3 s, para não soar sempre igual
      const pause = process.env.HOLD_PAUSE_MS ? Number(process.env.HOLD_PAUSE_MS) : 1500 + Math.random() * 1500;
      await new Promise((r) => setTimeout(r, pause));
      if (this.closed) return;
      // a pessoa falou entretanto: entregam-se os resultados e é a vez dela que gera a resposta
      if (heard !== this.heard) messages = messages.filter((m) => (m as { type?: string }).type !== "response.create");
    }
    for (const m of messages) this.send(m);
  }

  async close(status: "completed" | "failed" | "transferred") {
    if (this.closed) return;
    this.set("CALL_ENDED");
    this.closed = true;
    clearTimeout(this.maxTimer);
    clearInterval(this.ticker);
    for (const e of this.provider.flush()) this.onEvent(e);
    this.ws.close();
    await this.pending;
    const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? null;
    await endCall(this.ctx, status, {
      engine: this.engineId, model: engine(this.engineId).model,
      latencySplitMs: { wait: median(this.split.map((x) => x.wait)), action: median(this.split.map((x) => x.action)), model: median(this.split.map((x) => x.model)) },
      latencyMedianMs: median(this.latencies), latencyMaxMs: this.latencies.length ? Math.max(...this.latencies) : null, turns: this.latencies.length,
      interruptions: this.interruptions, prematureCuts: this.prematureCuts, silenceChecks: this.silenceChecks,
      narrationCuts: this.narrationCuts, recoveries: this.recoveries, toolCalls: this.toolCalls, toolFailures: this.toolFailures, audioGaps: this.underruns, providerUsage: this.usage,
    });
    this.out.event?.({ type: "ended", status, callId: this.ctx.callId });
    this.options.onClosed?.();
  }
}
