import type { Db } from "./db.ts";

export const STAGES = [
  ["new", "Novo contacto"], ["qualified", "Qualificado"], ["callback", "Aguarda retorno"],
  ["scheduled", "Reunião agendada"], ["done", "Reunião realizada"], ["converted", "Convertido"], ["closed", "Encerrado"],
] as const;

export const GENERAL_THEME = "Geral";

/** Template vertical Advocacia: áreas e termos usados para organizar pedidos por tema. Não é aconselhamento jurídico. */
export const ADVOCACIA: { name: string; keywords: string[] }[] = [
  { name: "Direito do Trabalho", keywords: ["despedimento", "despedido", "despediram", "despediu", "emprego", "salario", "patrao", "contrato de trabalho", "laboral", "ferias nao pagas", "assedio no trabalho", "trabalho"] },
  { name: "Direito da Família", keywords: ["divorcio", "divorciar", "guarda", "pensao de alimentos", "filhos", "casamento", "regulacao parental", "uniao de facto"] },
  { name: "Direito Penal", keywords: ["crime", "policia", "detido", "arguido", "queixa", "agressao", "burla", "tribunal criminal"] },
  { name: "Direito Civil", keywords: ["indemnizacao", "divida", "cobranca", "acidente", "vizinho", "danos", "responsabilidade civil"] },
  { name: "Direito Comercial", keywords: ["empresa", "sociedade", "socios", "insolvencia", "marca", "comercial"] },
  { name: "Direito Imobiliário", keywords: ["casa", "arrendamento", "renda", "senhorio", "inquilino", "imovel", "escritura", "condominio", "despejo"] },
  { name: "Direito Fiscal", keywords: ["financas", "imposto", "irs", "iva", "autoridade tributaria", "penhora fiscal"] },
  { name: "Imigração e Nacionalidade", keywords: ["nacionalidade", "visto", "autorizacao de residencia", "aima", "imigracao", "estrangeiro", "cidadania"] },
  { name: "Direito Administrativo", keywords: ["camara", "licenciamento", "concurso publico", "contraordenacao", "multa"] },
  { name: "Direito dos Contratos", keywords: ["contrato", "clausula", "rescisao", "incumprimento"] },
  { name: "Sucessões", keywords: ["heranca", "partilhas", "testamento", "herdeiros", "falecimento", "obito"] },
];

/** «geral» serve qualquer prestador de serviços e começa sem temas: cada negócio cria os seus serviços. */
export async function seedOrganization(db: Db, orgId: string, orgName: string, sector: "geral" | "advocacia" = "geral") {
  const legal = sector === "advocacia";
  await db.query("update organizations set sector=$2 where id=$1", [orgId, sector]);
  for (const [i, [key, label]] of STAGES.entries())
    await db.query("insert into pipeline_stages values($1,$2,$3,$4)", [orgId, key, legal ? label.replace("Reunião", "Consulta") : label, i]);
  for (const s of legal ? ADVOCACIA : [])
    await db.query("insert into services(organization_id,name,keywords) values($1,$2,$3)", [orgId, s.name, s.keywords]);
  await db.query("insert into assistants(organization_id,greeting,farewell) values($1,$2,$3)", [
    orgId,
    `${orgName}, fala a Emma, a assistente virtual de voz. Em que posso ajudar?`,
    "Obrigada pelo seu contacto. Com licença, até breve.",
  ]);
  for (let day = 1; day <= 5; day++)
    for (const [a, b] of [[9 * 60, 13 * 60], [14 * 60, 18 * 60]])
      await db.query("insert into business_hours(organization_id,weekday,start_min,end_min) values($1,$2,$3,$4)", [orgId, day, a, b]);
  await db.query("insert into subscriptions(organization_id) values($1)", [orgId]);
}
