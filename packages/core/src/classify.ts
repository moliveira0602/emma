import { GENERAL_THEME } from "./template.ts";

export const INTENTS = [
  "novo_cliente", "cliente_existente", "pedido_informacao", "pedido_orcamento", "pedido_consulta", "cancelamento",
  "reagendamento", "pedido_retorno", "falar_profissional", "fornecedor", "reclamacao", "nao_relacionado", "potencialmente_urgente",
] as const;
export type Intent = (typeof INTENTS)[number];

export const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const has = (text: string, term: string) => new RegExp(`(^|[^a-z0-9])${term}($|[^a-z0-9])`).test(text);

export function themeByKeywords(text: string, services: { name: string; keywords: string[] }[]) {
  const t = norm(text);
  let best = GENERAL_THEME, score = 0;
  for (const s of services) {
    // expressões com várias palavras são mais específicas e pesam mais
    const hits = s.keywords.reduce((n, k) => n + (has(t, norm(k)) ? norm(k).split(" ").length : 0), 0);
    if (hits > score) [best, score] = [s.name, hits];
  }
  return best;
}

const RULES: [Intent, string[]][] = [
  ["potencialmente_urgente", ["urgente", "urgencia", "detido", "hoje mesmo", "prazo acaba", "violencia"]],
  ["reagendamento", ["reagendar", "remarcar", "adiar a consulta", "mudar a consulta"]],
  ["cancelamento", ["cancelar", "desmarcar"]],
  ["reclamacao", ["reclamacao", "reclamar", "insatisfeito"]],
  ["fornecedor", ["fornecedor", "proposta comercial", "somos da empresa"]],
  ["pedido_orcamento", ["orcamento", "quanto custa", "honorarios", "preco"]],
  ["pedido_consulta", ["consulta", "marcar", "agendar", "reuniao"]],
  ["pedido_retorno", ["liguem", "ligar de volta", "devolver a chamada", "retorno"]],
  ["falar_profissional", ["falar com o doutor", "falar com a doutora", "falar com um advogado", "falar com uma pessoa"]],
  ["cliente_existente", ["meu processo", "ja sou cliente", "sou cliente"]],
];
export function intentByKeywords(text: string): Intent {
  const t = norm(text);
  return RULES.find(([, terms]) => terms.some((k) => has(t, k)))?.[0] ?? "pedido_informacao";
}
