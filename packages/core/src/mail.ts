import nodemailer from "nodemailer";
import { DateTime } from "luxon";
import { type Db, notify, withOrg } from "./db.ts";

export const mailConfigured = () => !!(process.env.EMMA_SMTP_HOST && process.env.EMMA_MAIL_FROM);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 200);

/** Prepara os e-mails de uma chamada terminada. Corre uma única vez por chamada e tipo. */
export async function queueCallEmails(db: Db, orgId: string, callId: string) {
  const d = (await db.query(
    `select c.environment, c.outcome, c.from_e164, ct.name, ct.phone_e164, ct.email, o.name org, o.sector, o.timezone,
       o.team_email, o.email_team, o.email_client, l.theme, l.description, s.data summary,
       (select data->>'email' from call_events where call_id=c.id and type='email_confirmed' order by id desc limit 1) confirmed
     from calls c join organizations o on o.id=c.organization_id join call_summaries s on s.call_id=c.id
     left join contacts ct on ct.id=c.contact_id left join leads l on l.id=c.lead_id where c.id=$1`, [callId])).rows[0];
  if (!d || d.outcome === "Sem conversa") return;
  const appt = (await db.query("select a.starts_at, p.name from appointments a join professionals p on p.id=a.professional_id where a.call_id=$1 and a.status='confirmed' order by a.starts_at limit 1", [callId])).rows[0];
  const when = appt && DateTime.fromJSDate(appt.starts_at, { zone: d.timezone }).setLocale("pt-PT").toFormat("cccc, d 'de' LLLL 'às' HH:mm");
  const test = d.environment === "test" ? "[Simulação] " : "";
  const meeting = d.sector === "advocacia" ? "Consulta" : "Reunião";
  const list = (title: string, items?: string[]) => (items?.length ? `\n${title}:\n${items.map((i) => `- ${i}`).join("\n")}\n` : "");

  const mails: { kind: "client" | "team"; to: string; subject: string; body: string }[] = [];
  // ao cliente só vão factos confirmados: nunca inferências, prioridades ou notas internas
  if (d.email_client && d.confirmed) mails.push({
    kind: "client", to: d.confirmed, subject: `${test}${d.org} · recebemos o seu contacto`,
    body: [
      `Olá${d.name ? ` ${d.name}` : ""},`,
      `Obrigada pela chamada. Fica aqui a confirmação do que combinámos.`,
      // o assunto de um pedido jurídico é sigiloso e não segue por e-mail
      d.sector !== "advocacia" && d.theme && d.theme !== "Geral" ? `Assunto: ${d.theme}` : "",
      d.sector !== "advocacia" && d.description ? `Pedido: ${d.description}` : "",
      appt ? `${meeting} marcada: ${when}, com ${appt.name}.` : "A equipa vai analisar o pedido e entrar em contacto consigo.",
      `Se algo não estiver certo, responda a este e-mail.`,
      `Até breve,\n${d.org}`,
    ].filter(Boolean).join("\n\n"),
  });
  if (d.email_team && d.team_email) mails.push({
    kind: "team", to: d.team_email,
    subject: `${test}Chamada: ${d.name || d.from_e164 || "contacto sem nome"} · ${d.theme || "Geral"} · ${d.outcome}`,
    body: [
      `Contacto: ${d.name || "por confirmar"}\nTelefone: ${d.phone_e164 || d.from_e164 || "não indicado"}\nE-mail: ${d.confirmed || d.email || "não indicado"}`,
      `Tema: ${d.theme || "Geral"}\nResultado: ${d.outcome}${appt ? `\n${meeting}: ${when} com ${appt.name}` : ""}`,
      d.description ? `Pedido: ${d.description}` : "",
      d.summary.summary ? `Resumo: ${d.summary.summary}` : "",
      list("Declarado", d.summary.statedFacts) + list("Inferido (por confirmar)", d.summary.inferences) + list("Em falta", d.summary.missingInfo) + list("Próximas ações", d.summary.nextActions),
      `Ficha da chamada: ${process.env.WEB_ORIGIN || "http://localhost:3470"}/chamadas/${callId}`,
    ].filter(Boolean).join("\n\n"),
  });

  for (const m of mails) {
    const ready = mailConfigured();
    const r = await db.query(
      `insert into email_outbox(organization_id,call_id,kind,recipient,subject,body,status,error) values($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (call_id,kind) do nothing returning id`,
      [orgId, callId, m.kind, m.to, oneLine(m.subject), m.body, ready ? "pending" : "skipped", ready ? null : "Envio de e-mail por configurar"]);
    if (r.rowCount && ready) await db.query("insert into jobs(organization_id,kind,payload) values($1,'send_email',$2)", [orgId, JSON.stringify({ emailId: r.rows[0].id })]);
  }
}

type Sender = { sendMail(m: object): Promise<unknown> };
const smtp = (): Sender => {
  const port = Number(process.env.EMMA_SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.EMMA_SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: process.env.EMMA_SMTP_USER ? { user: process.env.EMMA_SMTP_USER, pass: process.env.EMMA_SMTP_PASS } : undefined,
    connectionTimeout: 15_000,
  });
};

export async function sendQueuedEmail(orgId: string, emailId: string, sender: Sender = smtp()) {
  const m = await withOrg(orgId, async (db) => (await db.query(
    "select e.*, o.name org, o.team_email from email_outbox e join organizations o on o.id=e.organization_id where e.id=$1 and e.status<>'sent'", [emailId])).rows[0]);
  if (!m) return;
  const mark = (status: string, error: string | null) => withOrg(orgId, async (db) => {
    await db.query("update email_outbox set status=$2, error=$3, sent_at=case when $2='sent' then now() end where id=$1", [emailId, status, error]);
    await notify(db, orgId, "calls", m.call_id);
  });
  try {
    await sender.sendMail({
      from: { name: m.org, address: process.env.EMMA_MAIL_FROM! }, to: { address: m.recipient, name: "" },
      replyTo: m.kind === "client" ? m.team_email || undefined : undefined, subject: m.subject, text: m.body,
    });
  } catch (e) {
    await mark("failed", (e as Error).message.slice(0, 300));
    throw e; // o worker volta a tentar
  }
  await mark("sent", null);
}
