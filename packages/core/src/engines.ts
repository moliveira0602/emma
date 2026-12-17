/** Motores de voz comparáveis no Simulador. As chamadas reais usam VOICE_ENGINE. */
export const ENGINE_IDS = ["openai", "openai-mini", "gemini"] as const;
export type EngineId = (typeof ENGINE_IDS)[number];
export const GEMINI_VOICES = ["Kore", "Aoede", "Puck", "Charon", "Zephyr"] as const;

export function engine(id: EngineId) {
  if (id === "gemini") return {
    id, label: "Gemini Live", model: process.env.GEMINI_MODEL || "gemini-4-live",
    key: process.env.EMMA_GEMINI_API_KEY || "", envKey: "EMMA_GEMINI_API_KEY",
  };
  return {
    id, label: id === "openai" ? "OpenAI Realtime" : "OpenAI Realtime mini",
    model: id === "openai" ? process.env.REALTIME_MODEL || "gpt-realtime-2.1" : "gpt-realtime-2.1-mini",
    key: process.env.EMMA_OPENAI_API_KEY || "", envKey: "EMMA_OPENAI_API_KEY",
  };
}
export const liveEngine = (): EngineId => ENGINE_IDS.find((id) => id === process.env.VOICE_ENGINE) ?? "openai";
export const listEngines = () => ENGINE_IDS.map((id) => {
  const e = engine(id);
  return { id, label: e.label, model: e.model, available: !!e.key, envKey: e.envKey };
});
