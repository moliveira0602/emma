import { describe, expect, it } from "vitest";
import { AFFIRMATIVE } from "../src/validate.ts";

// o \b do JavaScript não reconhece letras acentuadas: «sí», «sì» e «está» nunca contavam como sim
// e a Emma pedia a confirmação do e-mail até esgotar o limite da ferramenta (chamada de 21-12, 14:30)
describe("confirmação dita por quem liga", () => {
  it.each(["Sí.", "Sì.", "Sim.", "Sim, está correto.", "That's it.", "Está certo", "tá bem", "Sim, é isso", "yes", "Sí, sí"])("«%s» confirma", (t) =>
    expect(AFFIRMATIVE.test(t)).toBe(true));
  it.each(["Não, é oxis.", "Não, está errado", "Está errado", "não está certo", "falta uma letra", "No, that's wrong", "ízad.", "Влік", "simples", "Hum"])("«%s» não confirma", (t) =>
    expect(AFFIRMATIVE.test(t)).toBe(false));
});
