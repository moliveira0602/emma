import { afterEach, describe, expect, it, vi } from "vitest";
import { embed } from "../src/index.ts";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("OpenRouter", () => {
  it("é usado para texto quando há chave, sem permitir retenção de dados", async () => {
    const calls: [string, any][] = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      calls.push([url, JSON.parse(init.body)]);
      return Response.json({ data: [{ embedding: [1, 0] }] });
    });
    vi.stubEnv("EMMA_OPENROUTER_API_KEY", "test-only");
    expect(await embed(["olá"])).toEqual([[1, 0]]);
    expect(calls[0][0]).toBe("https://openrouter.ai/api/v1/embeddings");
    expect(calls[0][1]).toMatchObject({ model: "openai/text-embedding-3-small", provider: { data_collection: "deny", zdr: true } });
  });
});
