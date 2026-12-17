import { describe, expect, it } from "vitest";
import { patience, TurnDetector } from "../src/turns.ts";

const s = { base: 800, hesitant: 1800, dictation: 2200, name: 1300, minSpeech: 100, bargeInSpeech: 240, threshold: 450 };
const chunk = 40;
/** alimenta o detetor com [volume, duração] e devolve os instantes em que mudou */
function run(d: TurnDetector, parts: [number, number][], allowed = 800, playing = false) {
  const events: string[] = [];
  let t = 0;
  for (const [rms, ms] of parts) for (let i = 0; i < ms; i += chunk) {
    const e = d.push(rms, chunk, playing, () => allowed);
    t += chunk;
    if (e) events.push(`${e}@${t}`);
  }
  return events;
}

describe("paciência conforme o contexto", () => {
  const p = (caller: string, assistant = "Então, conte lá.") => patience({ assistant, caller }, s);
  it("frase completa: resposta rápida", () => expect(p("Tenho o site em baixo desde ontem.")).toBe(800));
  it("frase a meio ou hesitação: espera mais", () => {
    for (const t of ["Então,", "É que...", "O meu problema é que", "Queria saber se", "I would like to speak with my", "Olá, boa noite."]) expect(p(t), t).toBeGreaterThanOrEqual(1800);
  });
  it("ditado de números e nomes: espera ainda mais", () => {
    expect(p("925 552 5")).toBe(2200);
    expect(p("José", "Como se chama?")).toBe(1300);
    expect(p("o meu número é", "Claro.")).toBeGreaterThanOrEqual(1800);
  });
  it("número completo já não precisa de espera longa", () => expect(p("É o 912 345 678", "Qual é o seu número?")).toBe(800));
  it("sem texto ainda: pouca fala pede paciência, exceto numa pergunta de sim ou não", () => {
    expect(patience({ assistant: "Em que posso ajudar?", caller: "", voicedMs: 800 }, s)).toBe(1500);
    expect(patience({ assistant: "Prefere de manhã ou de tarde?", caller: "", voicedMs: 500 }, s)).toBe(800);
    expect(patience({ assistant: "Em que posso ajudar?", caller: "", voicedMs: 3000 }, s)).toBe(800);
  });
  it("quem pede um momento tem-no", () => expect(p("Deixe-me ver aqui")).toBeGreaterThanOrEqual(3000));
});

describe("deteção de turnos", () => {
  it("não fecha o turno numa pausa mais curta que a tolerância, e fecha numa mais longa", () => {
    expect(run(new TurnDetector(s), [[2000, 600], [50, 600], [2000, 600], [50, 1000]])).toEqual(["start@120", "end@2600"]);
  });
  it("algarismos com silêncios entre eles ficam num só turno durante o ditado", () => {
    const digits: [number, number][] = [[2000, 400], [50, 1600], [2000, 400], [50, 1600], [2000, 400], [50, 2400]];
    expect(run(new TurnDetector(s), digits, 2200).map((e) => e.split("@")[0])).toEqual(["start", "end"]);
  });
  it("um estalido não conta como fala, e o eco da própria voz não interrompe", () => {
    expect(run(new TurnDetector(s), [[3000, 40], [50, 400]])).toEqual([]);
    expect(run(new TurnDetector(s), [[600, 800]], 800, true)).toEqual([]);
    expect(run(new TurnDetector(s), [[3000, 800]], 800, true)[0]).toBe("start@240");
  });
});

describe("espera conforme o que foi perguntado", () => {
  const wait = (assistant: string) => patience({ assistant, caller: "", voicedMs: 3000 });
  it("mencionar o número sem o pedir não alonga a espera", () => {
    expect(wait("Entraremos em contacto pelo número que indicou. Mais alguma coisa?")).toBe(wait("Mais alguma coisa?"));
  });
  it("telefone e e-mail esperam mais do que o nome", () => {
    expect(wait("E qual é o seu número de contacto?")).toBeGreaterThan(wait("Como se chama?"));
    expect(wait("Como se chama?")).toBeGreaterThan(wait("Mais alguma coisa?"));
    expect(wait("Diga-me o seu nome e o contacto telefónico, por favor.")).toBe(wait("E o seu telefone?"));
  });
});
