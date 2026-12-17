import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { checkEmail, checkName, checkPhone, closePool, executeTool, getPool, migrate, seedOrganization, startCall, withOrg, type CallContext } from "../src/index.ts";

beforeAll(async () => { await migrate(() => {}); });
afterAll(async () => { await closePool(); });

async function call(from: string | null = null): Promise<CallContext> {
  const orgId = randomUUID();
  await withOrg(orgId, async (db) => {
    await db.query("insert into organizations(id,name) values($1,'Ferramentas')", [orgId]);
    await seedOrganization(db, orgId, "Ferramentas", "advocacia");
  });
  return startCall(orgId, { from, environment: "test", transport: "browser" });
}
const contacts = async (c: CallContext) => (await getPool().query("select name, phone_e164 from contacts where organization_id=$1", [c.orgId])).rows;

describe("validação sem inventar dados", () => {
  it("telefones", () => {
    expect(checkPhone("912 345 678")).toEqual({ value: "+351912345678" });
    expect(checkPhone("00 44 20 7946 0958")).toEqual({ value: "+442079460958" });
    expect(checkPhone("910 000 0")).toMatchObject({ problem: { reason: "INCOMPLETE" } });
    expect(checkPhone("9123456789")).toMatchObject({ problem: { reason: "TOO_LONG" } });
  });
  it("nomes pouco comuns e e-mails ditados", () => {
    for (const n of ["Zélia D'Orey-Vaz", "Nguyễn Thị Ánh", "Jo"]) expect(checkName(n), n).toEqual({ value: n });
    expect(checkEmail("ana.costa arroba exemplo ponto pt")).toEqual({ value: "ana.costa@exemplo.pt" });
  });
});

describe("ferramentas", () => {
  it("um número incompleto não faz perder o nome, e a correção completa-o sem duplicar o contacto", async () => {
    const c = await call();
    const first = await executeTool(c, "create_contact", { name: "Ana Exemplo", phone: "910 000 0", email: "" });
    expect(first).toMatchObject({ ok: false, error: "VALIDATION_ERROR", retryable: true, saved: ["name"], invalid_fields: [{ field: "phone", reason: "INCOMPLETE" }] });
    expect(await executeTool(c, "create_contact", { phone: "910 000 087" })).toMatchObject({ ok: true, known: { name: "Ana Exemplo", phone: "+351910000087" } });
    // corrigir substitui, mesmo voltando a um valor já usado
    await executeTool(c, "create_contact", { phone: "912 000 111" });
    await executeTool(c, "create_contact", { phone: "910 000 087" });
    expect(await contacts(c)).toEqual([{ name: "Ana Exemplo", phone_e164: "+351910000087" }]);
  });
  it("campos vazios ou opcionais mal formados não fazem recusar o pedido", async () => {
    const c = await call("+351910000001");
    expect(await executeTool(c, "create_lead", { description: "Site em baixo", area: "", priority: "média", intent: null, stated_facts: [] })).toMatchObject({ ok: true });
  });
  it("depois de três tentativas deixa de insistir; as recusas ficam registadas sem os valores", async () => {
    const c = await call();
    let last;
    for (const n of ["91", "912", "9123"]) last = await executeTool(c, "create_contact", { phone: n });
    expect(last).toMatchObject({ retryable: false });
    const rows = (await getPool().query("select data from call_events where call_id=$1 and type='tool'", [c.callId])).rows;
    expect(rows).toHaveLength(3);
    expect(JSON.stringify(rows)).not.toContain("9123");
  });
  it("uma falha temporária do backend repete-se sozinha; se persistir, nada é dado como feito", async () => {
    const c = await call("+351910000002");
    const db = vi.spyOn(getPool(), "connect");
    const down = () => Promise.reject(new Error("base de dados indisponível"));
    db.mockImplementationOnce(down);
    expect(await executeTool(c, "create_lead", { description: "Orçamento" })).toMatchObject({ ok: true });
    db.mockImplementationOnce(down).mockImplementationOnce(down);
    expect(await executeTool(c, "create_lead", { description: "Outro" })).toMatchObject({ ok: false, error: "TEMPORARY_FAILURE", state: "nothing_saved", retryable: true });
    db.mockRestore();
  });
  it("o e-mail só é guardado depois de soletrado e confirmado, e uma letra em falta corrige-se", async () => {
    const c = await call("+351910000003");
    const email = async () => (await getPool().query("select email from contacts where organization_id=$1", [c.orgId])).rows[0]?.email ?? null;
    const first = await executeTool(c, "create_contact", { name: "Ana", email: "carvalho.teste@example.com" });
    expect(first).toMatchObject({ ok: true, reply: true, email_saved: false, spell: "C, A, R, V, A, L, H, O, ponto, T, E, S, T, E, arroba example ponto com" });
    expect(await email()).toBeNull();
    // um "confirmado" sobre um endereço diferente do soletrado não passa
    expect(await executeTool(c, "create_contact", { email: "mcarvalho.teste@example.com", email_confirmed: true })).toMatchObject({ email_saved: false });
    await executeTool(c, "create_contact", { email: "mcarvalho.teste@example.com", email_confirmed: true });
    expect(await email()).toBe("mcarvalho.teste@example.com");
  });
});
