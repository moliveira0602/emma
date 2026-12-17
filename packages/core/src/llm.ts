/**
 * Fornecedor dos modelos de TEXTO (resumos e embeddings): OpenRouter se houver chave, senão OpenAI.
 * A voz em tempo real não passa por aqui.
 */
export function textProvider() {
  const router = process.env.EMMA_OPENROUTER_API_KEY;
  if (router) return {
    name: "openrouter" as const, base: "https://openrouter.ai/api/v1", key: router,
    embeddingModel: process.env.EMBEDDING_MODEL_OPENROUTER || "openai/text-embedding-3-small",
    // dados de clientes: só fornecedores que não os guardam, e que cumprem o esquema JSON pedido
    routing: { provider: { data_collection: "deny", zdr: process.env.OPENROUTER_ZDR !== "false", require_parameters: true } },
    analysisModel: process.env.ANALYSIS_MODEL || "",
  };
  const gemini = process.env.EMMA_GEMINI_API_KEY;
  if (gemini) return {
    name: "gemini" as const, base: "https://generativelanguage.googleapis.com/v1beta/openai", key: gemini,
    embeddingModel: "", // a pesquisa de conhecimento fica só por texto
    routing: {}, analysisModel: process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash-lite",
  };
  const openai = process.env.EMMA_OPENAI_API_KEY;
  if (!openai) return null;
  return {
    name: "openai" as const, base: "https://api.openai.com/v1", key: openai,
    embeddingModel: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
    routing: {}, analysisModel: process.env.ANALYSIS_MODEL || "",
  };
}

export async function callTextApi(provider: NonNullable<ReturnType<typeof textProvider>>, path: string, body: object, timeoutMs: number) {
  return fetch(provider.base + path, {
    method: "POST", signal: AbortSignal.timeout(timeoutMs),
    headers: { authorization: `Bearer ${provider.key}`, "content-type": "application/json" },
    body: JSON.stringify({ ...body, ...provider.routing }),
  });
}
