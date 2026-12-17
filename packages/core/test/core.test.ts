import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  addDocument, addTranscript, analyzeCall, closePool, endCall, executeTool, getPool, migrate, searchKnowledge,
  seedOrganization, startCall, withOrg, type CallContext,
} from "../src/index.ts";

async function newOrg(name: string, autonomy = 2) {
  const id = randomUUID();
  await withOrg(id, async (db) => {
    await db.query("insert into organizations(id,name,autonomy_level) values($1,$2,$3)", [id, name, autonomy]);
    await seedOrganization(db, id, name, "advocacia");
    await db.query("insert into professionals(organization_id,name,areas,phone_e164) values($1,'Dra. Teste',$2,'+351210000000')",
      [id, ["Direito do Trabalho", "Direito da Família"]]);
  });
  return id;
}
const call = (org: string, from = "+351910000001") => startCall(org, { environment: "test", transport: "browser", from });
const cards = (org: string) => withOrg(org, async (db) => (await db.query("select * from leads order by created_at")).rows);
const finish = async (ctx: CallContext) => { await endCall(ctx, "completed"); await analyzeCall(ctx.orgId, ctx.callId); };

beforeAll(async () => { await migrate(() => {}); });
afterAll(closePool);

describe("conta nova", () => {
  it("é de um prestador de serviços, sem áreas de Direito", async () => {
    const id = randomUUID();
    await withOrg(id, async (db) => {
      await db.query("insert into organizations(id,name) values($1,'Oficina')", [id]);
      await seedOrganization(db, id, "Oficina");
      expect((await db.query("select sector from organizations where id=$1", [id])).rows[0].sector).toBe("geral");
      expect((await db.query("select 1 from services where organization_id=$1", [id])).rowCount).toBe(0);
    });
  });
});

describe("isolamento entre organizações", () => {
  it("uma organização não vê nem escreve dados de outra", async () => {
    const [a, b] = [await newOrg("A"), await newOrg("B")];
    await executeTool(await call(a), "create_lead", { description: "Fui despedido" });
    expect(await cards(a)).toHaveLength(1);
    expect(await cards(b)).toHaveLength(0);
    await expect(withOrg(b, (db) => db.query("insert into contacts(organization_id,name) values($1,'x')", [a]))).rejects.toThrow(/row-level security/);
    await expect(withOrg(b, (db) => db.query("select * from users"))).rejects.toThrow(/permission denied/);
  });
});

describe("pipeline automático por tema", () => {
  it("agrupa o mesmo tema num cartão e separa temas diferentes", async () => {
    const org = await newOrg("Tema");
    const c1 = await call(org);
    await executeTool(c1, "create_contact", { name: "Ana Silva" });
    await executeTool(c1, "create_lead", { description: "Despedimento sem justa causa", stated_facts: ["Foi despedida na sexta-feira"] });
    let list = await cards(org);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ theme: "Direito do Trabalho", stage: "qualified" });
    expect(list[0].details.statedFacts).toEqual(["Foi despedida na sexta-feira"]);
    expect(list[0].professional_id).toBeTruthy();

    const c2 = await call(org);
    await executeTool(c2, "create_contact", { name: "Ana Silva" });
    await executeTool(c2, "create_lead", { description: "Novidades sobre o despedimento" });
    expect(await cards(org)).toHaveLength(1);

    const c3 = await call(org);
    await executeTool(c3, "create_lead", { description: "Quero tratar do divórcio" });
    list = await cards(org);
    expect(list.map((l) => l.theme).sort()).toEqual(["Direito da Família", "Direito do Trabalho"]);
  });

  it("cria e preenche o cartão depois da chamada mesmo sem o modelo usar ferramentas", async () => {
    const org = await newOrg("Posterior");
    const ctx = await call(org);
    await addTranscript(ctx, "caller", "Bom dia, o meu senhorio quer aumentar a renda da casa e preciso de marcar uma consulta.");
    await finish(ctx);
    const [card] = await cards(org);
    expect(card.theme).toBe("Direito Imobiliário");
    expect(card.intent).toBe("pedido_consulta");
    expect(card.details.statedFacts[0]).toContain("senhorio");
  });

  it("não cria cartão para uma chamada sem conversa", async () => {
    const org = await newOrg("Vazia");
    await finish(await call(org));
    expect(await cards(org)).toHaveLength(0);
  });

  it("avança para 'Aguarda retorno' e respeita uma decisão humana", async () => {
    const org = await newOrg("Retorno");
    const ctx = await call(org);
    await executeTool(ctx, "request_callback", { reason: "Falar sobre a herança" });
    expect((await cards(org))[0].stage).toBe("callback");
    await withOrg(org, (db) => db.query("update leads set stage='new', locked_by_human=true"));
    await executeTool(ctx, "update_lead", { description: "Herança e partilhas", priority: "alta" });
    expect((await cards(org))[0]).toMatchObject({ stage: "new", priority: "alta" });
  });
});

describe("motor de ações", () => {
  it("aplica o nível de autonomia e valida a entrada", async () => {
    const org = await newOrg("Nivel1", 1);
    const ctx = await call(org);
    expect(await executeTool(ctx, "check_availability", {})).toMatchObject({ ok: false, error: "acao_nao_permitida" });
    expect(await executeTool(ctx, "create_contact", {})).toMatchObject({ ok: false, error: "VALIDATION_ERROR" });
  });

  it("é idempotente e exige confirmação e um horário realmente oferecido", async () => {
    const org = await newOrg("Agenda");
    const ctx = await call(org);
    expect(await executeTool(ctx, "create_appointment", { slot_id: "h9", name: "Rui", caller_confirmed: true })).toMatchObject({ error: "horario_nao_oferecido" });
    const free = (await executeTool(ctx, "check_availability", { area: "Direito do Trabalho" })) as any;
    const args = { slot_id: free.slots[0].slot_id, name: "Rui Costa", caller_confirmed: false };
    expect(await executeTool(ctx, "create_appointment", args)).toMatchObject({ error: "sem_confirmacao" });
    const first = await executeTool(ctx, "create_appointment", { ...args, caller_confirmed: true });
    const again = await executeTool(ctx, "create_appointment", { ...args, caller_confirmed: true });
    expect(first.ok).toBe(true);
    expect(again).toEqual(first);
    expect((await cards(org))[0].stage).toBe("scheduled");
  });

  it("duas chamadas simultâneas não marcam o mesmo horário", async () => {
    const org = await newOrg("Corrida");
    const [a, b] = [await call(org, "+351910000010"), await call(org, "+351910000011")];
    const slot = async (c: CallContext) => ((await executeTool(c, "check_availability", {})) as any).slots[0].slot_id;
    const [sa, sb] = [await slot(a), await slot(b)];
    const results = await Promise.all([
      executeTool(a, "create_appointment", { slot_id: sa, name: "Um", caller_confirmed: true }),
      executeTool(b, "create_appointment", { slot_id: sb, name: "Dois", caller_confirmed: true }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)?.error).toBe("horario_ocupado");
  });

  it("não cancela marcações anteriores só com o número de telefone", async () => {
    const org = await newOrg("Cancelar");
    const r = await executeTool(await call(org), "cancel_appointment", { note: "consulta de amanhã" });
    expect(r).toMatchObject({ ok: true, cancelled: false });
  });
});

describe("conhecimento", () => {
  it("só devolve informação aprovada da própria organização", async () => {
    const [a, b] = [await newOrg("K1"), await newOrg("K2")];
    await withOrg(a, (db) => addDocument(db, a, { type: "manual", origin: "teste", title: "Honorários", content: "A primeira consulta custa 60 euros." }));
    const ask = (org: string) => withOrg(org, (db) => searchKnowledge(db, "quanto custa a consulta?"));
    expect(await ask(a)).toHaveLength(0);
    await withOrg(a, (db) => db.query("update knowledge_documents set status='approved'"));
    expect(await ask(a)).toHaveLength(1);
    expect(await ask(b)).toHaveLength(0);
    expect((await getPool().query("select 1")).rowCount).toBe(1);
  });
});

describe("por confirmar e repetição do resumo", () => {
  it("um nome ouvido na chamada fica por confirmar", async () => {
    const org = await newOrg("Nomes");
    await executeTool(await call(org), "create_contact", { name: "Marta Quintela" });
    const c = await withOrg(org, async (db) => (await db.query("select name_confirmed from contacts")).rows);
    expect(c).toEqual([{ name_confirmed: false }]);
  });
  it("com o modelo em baixo volta a tentar e só no fim usa as regras", async () => {
    const org = await newOrg("Resumo");
    const ctx = await call(org);
    await addTranscript(ctx, "caller", "Fui despedido ontem.");
    await endCall(ctx, "completed");
    const env = { ...process.env };
    Object.assign(process.env, { EMMA_OPENROUTER_API_KEY: "x", ANALYSIS_MODEL: "x/y" });
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    const summaries = () => withOrg(org, async (db) => (await db.query("select method from call_summaries")).rows);
    try {
      await expect(analyzeCall(ctx.orgId, ctx.callId, { canRetry: true })).rejects.toThrow("503");
      expect(await summaries()).toEqual([]);
      await analyzeCall(ctx.orgId, ctx.callId);
      expect(await summaries()).toEqual([{ method: "rules" }]);
    } finally { process.env = env; vi.unstubAllGlobals(); }
  });
});
