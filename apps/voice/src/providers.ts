import { engine, type EngineId } from "@emma/core";
import { pcm24To16, pcm24ToUlaw8, ulawToPcm8 } from "./audio.ts";

export type SessionConfig = { instructions: string; tools: any[]; voice: string; speed: number; language: string; vocabulary?: string[] };
export type ToolCall = { id: string; name: string; args: unknown };
export type ToolOutput = { id: string; name: string; result: unknown };
export type Format = { type: "audio/pcmu" } | { type: "audio/pcm"; rate: 24000 };

/** Eventos comuns a qualquer fornecedor. O áudio já vem no formato do transporte. */
export type ProviderEvent =
  | { type: "ready" }
  | { type: "send"; message: unknown }
  | { type: "audio"; itemId: string; data: string }
  | { type: "barge_in" }
  | { type: "tools_cancelled"; ids: string[] }
  | { type: "line"; speaker: "caller" | "assistant"; text: string; at: Date }
  | { type: "tools"; calls: ToolCall[] }
  | { type: "usage"; usage: unknown }
  | { type: "error"; code?: string; message?: string };

export interface Provider {
  url: string;
  headers: Record<string, string>;
  /** primeira mensagem, ou nada se o fornecedor falar primeiro */
  hello(): unknown | null;
  parse(message: any): ProviderEvent[];
  audio(base64: string): unknown;
  /** pede a saudação, ou a continuação depois de uma reconexão */
  start(history: string[]): unknown[];
  toolResults(outputs: ToolOutput[]): unknown[];
  truncate(itemId: string, playedMs: number): unknown | null;
  /** texto ainda não entregue quando a chamada termina */
  flush(): ProviderEvent[];
  /** a ponte marca o início e o fim de cada fala (em vez do detetor do fornecedor) */
  manual: boolean;
  activity(speaking: boolean): unknown | null;
  /** instrução interna para a assistente falar (silêncio, resposta em falta) */
  nudge(text: string): unknown[];
  /** o que se percebeu até agora da fala e da resposta em curso */
  partial(): { caller: string; assistant: string };
  /** a avisar que se segue um ditado, para o fornecedor ter mais paciência */
  expect(dictation: boolean): unknown | null;
}

// gravações que não mudam o que se diz a seguir: correm enquanto a assistente fala
const SILENT = new Set(["create_lead", "update_lead", "create_contact"]);
const resumeNote = (history: string[]) =>
  `A ligação ao motor de voz foi restabelecida. Não repitas a saudação; pede desculpa pela falha e continua. Conversa até aqui:\n${history.join("\n")}`;

export function openAiProvider(id: EngineId, config: SessionConfig, format: Format): Provider {
  const e = engine(id);
  let calls: ToolCall[] = [], speechAt = new Date(), eagerness = "auto";
  return {
    url: `${process.env.OPENAI_REALTIME_URL || "wss://api.openai.com/v1/realtime"}?model=${e.model}`,
    headers: { Authorization: `Bearer ${e.key}` },
    hello: () => null,
    parse(m) {
      switch (m.type) {
        case "session.created":
          return [{ type: "send", message: { type: "session.update", session: {
            type: "realtime", output_modalities: ["audio"], instructions: config.instructions, tools: config.tools, tool_choice: "auto",
            audio: {
              input: {
                format,
                noise_reduction: { type: format.type === "audio/pcmu" ? "near_field" : "far_field" },
                // sem idioma fixo, para quem liga poder falar outra língua
                transcription: { model: process.env.TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe" },
                turn_detection: { type: "semantic_vad", eagerness: "auto", create_response: true, interrupt_response: true },
              },
              output: { format, voice: config.voice, speed: config.speed },
            },
          } } }];
        case "session.updated": return [{ type: "ready" }];
        case "response.output_audio.delta": return [{ type: "audio", itemId: m.item_id, data: m.delta }];
        case "input_audio_buffer.speech_started": speechAt = new Date(); return [{ type: "barge_in" }];
        case "conversation.item.input_audio_transcription.completed": return [{ type: "line", speaker: "caller", text: m.transcript, at: speechAt }];
        case "response.output_audio_transcript.done": return [{ type: "line", speaker: "assistant", text: m.transcript, at: new Date() }];
        case "response.function_call_arguments.done": {
          let args: unknown = null;
          try { args = JSON.parse(m.arguments || "{}"); } catch { /* a validação rejeita */ }
          calls.push({ id: m.call_id, name: m.name, args });
          return [];
        }
        case "response.done": {
          const out: ProviderEvent[] = [];
          if (m.response?.usage) out.push({ type: "usage", usage: m.response.usage });
          if (calls.length) out.push({ type: "tools", calls: calls.splice(0) });
          return out;
        }
        case "error": return [{ type: "error", code: m.error?.code, message: m.error?.message }];
        default: return [];
      }
    },
    audio: (audio) => ({ type: "input_audio_buffer.append", audio }),
    start: (history) => [
      ...(history.length ? [{ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text: resumeNote(history) }] } }] : []),
      { type: "response.create" },
    ],
    toolResults: (outputs) => [
      ...outputs.map((o) => ({ type: "conversation.item.create", item: { type: "function_call_output", call_id: o.id, output: JSON.stringify(o.result) } })),
      { type: "response.create" },
    ],
    truncate: (itemId, playedMs) => ({ type: "conversation.item.truncate", item_id: itemId, content_index: 0, audio_end_ms: playedMs }),
    flush: () => [],
    manual: false,
    activity: () => null,
    nudge: (text) => [{ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text }] } }, { type: "response.create" }],
    partial: () => ({ caller: "", assistant: "" }),
    expect(dictation) {
      const next = dictation ? "low" : "auto";
      if (next === eagerness) return null;
      eagerness = next;
      return { type: "session.update", session: { type: "realtime", audio: { input: { turn_detection: { type: "semantic_vad", eagerness, create_response: true, interrupt_response: true } } } } };
    },
  };
}

export function geminiProvider(config: SessionConfig, format: Format): Provider {
  const e = engine("gemini");
  const telephone = format.type === "audio/pcmu";
  const manual = (process.env.VAD_MODE || "adaptive") !== "provider";
  let interim = "";
  const rest = { bytes: Buffer.alloc(0) };
  let turn = 0, caller = "", callerAt = new Date(), assistant = "", assistantAt = new Date();
  // as transcrições chegam aos bocados: juntam-se e entregam-se no fim do turno
  function flush(): ProviderEvent[] {
    const out: ProviderEvent[] = [];
    if (caller.trim()) out.push({ type: "line", speaker: "caller", text: caller.trim(), at: callerAt });
    if (assistant.trim()) out.push({ type: "line", speaker: "assistant", text: assistant.trim(), at: assistantAt });
    caller = assistant = interim = "";
    return out;
  }
  const base = process.env.GEMINI_LIVE_URL || "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
  return {
    url: `${base}?key=${encodeURIComponent(e.key)}`,
    headers: {},
    hello: () => ({ setup: {
      model: `models/${e.model}`,
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voice } }, languageCode: config.language === "en" ? "en-GB" : config.language === "es" ? "es-ES" : config.language === "fr" ? "fr-FR" : config.language,
      } },
      systemInstruction: { parts: [{ text: config.instructions }] },
      // marcações e transferências esperam pelo resultado; as gravações não, para não cortar a fala
      tools: [{ functionDeclarations: config.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters, behavior: SILENT.has(t.name) ? "NON_BLOCKING" : "BLOCKING" })) }],
      inputAudioTranscription: { languageCodes: [...new Set([config.language, "en-US", "es-ES", "fr-FR"])], ...(config.vocabulary?.length ? { customVocabulary: config.vocabulary.slice(0, 100) } : {}) },
      outputAudioTranscription: {},
      contextWindowCompression: { slidingWindow: {} },
      // por omissão é a ponte que decide quando o turno acabou, com tolerância conforme o contexto
      realtimeInputConfig: { automaticActivityDetection: manual ? { disabled: true }
        : { startOfSpeechSensitivity: "START_SENSITIVITY_LOW", prefixPaddingMs: 300, silenceDurationMs: Number(process.env.TURN_SILENCE_MS) || 800 } },
    } }),
    parse(m) {
      const out: ProviderEvent[] = [];
      if (m.setupComplete) out.push({ type: "ready" });
      const c = m.serverContent;
      if (c?.inputTranscription?.text) {
        if (!caller) callerAt = new Date();
        caller += c.inputTranscription.text;
      }
      if (c?.interimInputTranscription?.text) interim = c.interimInputTranscription.text;
      if (c?.interrupted) out.push({ type: "barge_in" });
      for (const part of c?.modelTurn?.parts ?? []) {
        if (!part.inlineData?.data) continue;
        const data = telephone ? pcm24ToUlaw8(part.inlineData.data, rest) : part.inlineData.data;
        if (data) out.push({ type: "audio", itemId: `turn_${turn}`, data });
      }
      if (c?.outputTranscription?.text) {
        if (!assistant) assistantAt = new Date();
        assistant += c.outputTranscription.text;
      }
      if (c?.turnComplete || c?.interrupted) { out.push(...flush()); turn++; rest.bytes = Buffer.alloc(0); }
      if (m.toolCall?.functionCalls?.length) {
        // só a fala de quem liga: a resposta da assistente continua depois da ação
        if (caller.trim()) out.push({ type: "line", speaker: "caller", text: caller.trim(), at: callerAt });
        caller = "";
        out.push({ type: "tools", calls: m.toolCall.functionCalls.map((f: any) => ({ id: f.id, name: f.name, args: f.args ?? {} })) });
      }
      if (m.toolCallCancellation?.ids?.length) out.push({ type: "tools_cancelled", ids: m.toolCallCancellation.ids });
      if (m.usageMetadata) out.push({ type: "usage", usage: m.usageMetadata });
      if (m.error) out.push({ type: "error", code: String(m.error.code ?? ""), message: m.error.message });
      return out;
    },
    audio: (data) => ({ realtimeInput: { audio: telephone
      ? { data: ulawToPcm8(data), mimeType: "audio/pcm;rate=8000" }
      : { data: pcm24To16(data), mimeType: "audio/pcm;rate=16000" } } }),
    start: (history) => [{ realtimeInput: { text: history.length ? resumeNote(history) : "(A chamada acabou de ser atendida. Faz agora a saudação.)" } }],
    toolResults: (outputs) => [{ toolResponse: { functionResponses: outputs.map((o) => ({ id: o.id, name: o.name, response: o.result,
      // em silêncio se correu bem; se falhou, o modelo tem de saber
      ...(SILENT.has(o.name) ? { scheduling: (o.result as { ok: boolean }).ok && !(o.result as { reply?: boolean }).reply ? "SILENT" : "WHEN_IDLE" } : {}) })) } }],
    truncate: () => null, // a Gemini trata a interrupção do seu lado
    flush,
    manual,
    activity: (speaking) => (manual ? { realtimeInput: speaking ? { activityStart: {} } : { activityEnd: {} } } : null),
    nudge: (text) => [{ realtimeInput: { text } }],
    partial: () => ({ caller: interim.length > caller.length ? interim : caller, assistant }),
    expect: () => null,
  };
}

export const createProvider = (id: EngineId, config: SessionConfig, format: Format) =>
  id === "gemini" ? geminiProvider(config, format) : openAiProvider(id, config, format);
