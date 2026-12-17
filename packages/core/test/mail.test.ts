import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addTranscript, analyzeCall, closePool, endCall, executeTool, migrate, seedOrganization, sendQueuedEmail, startCall, withOrg } from "../src/index.ts";

beforeAll(async () => { await migrate(() => {}); });
afterAll(async () => { vi.unstubAllEnvs(); await closePool(); });

describe("e-mails após a chamada", () => {
  it("envia confirmação ao cliente e resumo à equipa, sem notas internas para o cliente", async () => {
    vi.stubEnv("EMMA_SMTP_HOST", "smtp.example.test");
    vi.stubEnv("EMMA_MAIL_FROM", "emma@example.test");
    const org = randomUUID();
    await withOrg(org, async (db) => {
      await db.query("insert into organizations(id,name,sector,team_email) values($1,'Estúdio','geral','equipa@example.test')", [org]);
      await seedOrganization(db, org, "Estúdio");
    });
    const ctx = await startCall(org, { environment: "test", transport: "browser", from: "+351910000055" });
    await addTranscript(ctx, "caller", "Preciso de um site novo.");
    await executeTool(ctx, "create_contact", { name: "Rita", email: "rita@example.test" });
    await executeTool(ctx, "create_contact", { email: "rita@example.test", email_confirmed: true });
    await executeTool(ctx, "create_lead", { description: "Site novo" });
    await endCall(ctx, "completed");
    await analyzeCall(org, ctx.callId);
    await analyzeCall(org, ctx.callId); // repetir não duplica

    const mails = await withOrg(org, async (db) => (await db.query("select * from email_outbox order by kind")).rows);
    expect(mails.map((m) => [m.kind, m.recipient, m.status])).toEqual([["client", "rita@example.test", "pending"], ["team", "equipa@example.test", "pending"]]);
    expect(mails[0].body).toContain("Site novo");
    expect(mails[0].body).not.toMatch(/Inferido|palavras-chave/);
    expect(mails[1].body).toContain("Inferido");

    const sent: any[] = [];
    await sendQueuedEmail(org, mails[0].id, { sendMail: async (m) => sent.push(m) });
    await sendQueuedEmail(org, mails[0].id, { sendMail: async (m) => sent.push(m) });
    expect(sent).toHaveLength(1);
    expect(sent[0].replyTo).toBe("equipa@example.test");
  });
});
