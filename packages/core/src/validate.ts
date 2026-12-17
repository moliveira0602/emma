export type FieldProblem = { field: string; reason: "MISSING" | "INVALID_FORMAT" | "INCOMPLETE" | "TOO_LONG" | "MISSING_COUNTRY_CODE"; hint?: string };

/** Os modelos preenchem campos opcionais com null ou texto vazio: isso é ausência, não erro. */
export function clean(value: unknown): any {
  if (Array.isArray(value)) { const a = value.map(clean).filter((v) => v !== undefined); return a.length ? a : undefined; }
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== undefined));
  if (value === null || (typeof value === "string" && /^\s*(|null|undefined|n\/a)\s*$/i.test(value))) return undefined;
  return value;
}

/** Normaliza o formato sem nunca acrescentar nem alterar algarismos ditados. */
export function checkPhone(raw: string): { value: string } | { problem: FieldProblem } {
  const bad = (reason: FieldProblem["reason"], hint?: string) => ({ problem: { field: "phone", reason, hint } });
  let v = raw.replace(/[\s.\-()/]/g, "");
  if (v.startsWith("00")) v = "+" + v.slice(2);
  if (!/^\+?\d+$/.test(v)) return bad("INVALID_FORMAT");
  if (v.startsWith("+351") || /^351\d{9}$/.test(v)) {
    const national = v.replace(/^\+?351/, "");
    return national.length === 9 ? { value: "+351" + national } : bad(national.length < 9 ? "INCOMPLETE" : "TOO_LONG", `ouvidos ${national.length} de 9 algarismos`);
  }
  if (v.startsWith("+")) return v.length >= 9 && v.length <= 16 ? { value: v } : bad(v.length < 9 ? "INCOMPLETE" : "TOO_LONG");
  if (/^[29]/.test(v)) return v.length === 9 ? { value: "+351" + v } : bad(v.length < 9 ? "INCOMPLETE" : "TOO_LONG", `ouvidos ${v.length} de 9 algarismos`);
  if (v.length < 9) return bad("INCOMPLETE", `ouvidos ${v.length} algarismos`);
  return bad("MISSING_COUNTRY_CODE", "peça o indicativo do país");
}

export function checkName(raw: string): { value: string } | { problem: FieldProblem } {
  const v = raw.trim().replace(/\s+/g, " ");
  if ((v.match(/\p{L}/gu)?.length ?? 0) < 2 || /\d/.test(v) || v.length > 120) return { problem: { field: "name", reason: "INCOMPLETE" } };
  return { value: v };
}

export function checkEmail(raw: string): { value: string } | { problem: FieldProblem } {
  const v = raw.toLowerCase().replace(/\s*\b(arroba|at)\b\s*/g, "@").replace(/\s+(ponto|dot|punto)\s+/g, ".").replace(/\s/g, "").replace(/\.$/, "");
  return /^[^@]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v) ? { value: v } : { problem: { field: "email", reason: "INVALID_FORMAT" } };
}

const SYMBOL: Record<string, string> = { ".": "ponto", "-": "hífen", _: "underscore", "+": "mais" };
/** O endereço letra a letra, para ser lido em voz alta: é assim que se ouve uma letra em falta. */
export function spellEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${[...local].map((c) => SYMBOL[c] ?? c.toUpperCase()).join(", ")}, arroba ${domain.replaceAll(".", " ponto ")}`;
}
