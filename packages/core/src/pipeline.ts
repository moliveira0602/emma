import { type Db, audit, notify } from "./db.ts";
import { GENERAL_THEME } from "./template.ts";

const RANK: Record<string, number> = { new: 0, qualified: 1, callback: 2, scheduled: 3, done: 4, converted: 5, closed: 6 };

export async function upsertContact(db: Db, orgId: string, c: { phone?: string | null; name?: string | null; email?: string | null; contactId?: string | null; phoneGiven?: boolean; heard?: boolean }) {
  let id = c.contactId ?? null;
  // o número só associa registos quando o nome não contradiz: várias pessoas podem partilhar um telefone
  if (!id && c.phone) {
    const found = await db.query(
      `select id from contacts where phone_e164=$1 and ($2::text is null or name is null or f_unaccent(lower(name))=f_unaccent(lower($2)))
       order by updated_at desc limit 1`, [c.phone, c.name ?? null]);
    id = found.rows[0]?.id ?? null;
  }
  if (id) {
    // um nome diferente do que já estava, ouvido numa chamada, volta a ficar por confirmar
    await db.query(`update contacts set name_confirmed = name_confirmed and not ($3 and $2::text is not null and f_unaccent(lower($2)) is distinct from f_unaccent(lower(coalesce(name,'')))) where id=$1`,
      [id, c.name ?? null, !!c.heard]);
    await db.query("update contacts set name=coalesce($2,name), email=coalesce($3,email), phone_e164=case when $5 then $4 else coalesce(phone_e164,$4) end, updated_at=now() where id=$1",
      [id, c.name ?? null, c.email ?? null, c.phone ?? null, !!c.phoneGiven]);
    return id;
  }
  const r = await db.query("insert into contacts(organization_id,name,phone_e164,email,name_confirmed) values($1,$2,$3,$4,$5) returning id",
    [orgId, c.name ?? null, c.phone ?? null, c.email ?? null, !(c.heard && c.name)]);
  return r.rows[0].id as string;
}

export interface CardInput {
  callId: string; contactId: string; environment: "live" | "test";
  theme?: string | null; description?: string | null; intent?: string | null;
  priority?: string | null; professionalId?: string | null; details?: Record<string, unknown>;
}

/**
 * Coração do pipeline: um cartão por contacto e tema. A mesma conversa (ou uma nova chamada
 * sobre o mesmo assunto) atualiza o cartão; um assunto diferente abre outro.
 */
export async function upsertCard(db: Db, orgId: string, i: CardInput): Promise<string> {
  const theme = i.theme?.trim() || GENERAL_THEME;
  const call = await db.query("select lead_id from calls where id=$1", [i.callId]);
  const linked = call.rows[0]?.lead_id as string | null;
  const open = "stage not in ('converted','closed')";
  let card = (await db.query(`select * from leads where contact_id=$1 and environment=$2 and theme=$3 and ${open}`,
    [i.contactId, i.environment, theme])).rows[0];
  if (linked && linked !== card?.id) {
    const current = (await db.query("select * from leads where id=$1", [linked])).rows[0];
    // tema ainda desconhecido nesta chamada → passa a ter o tema certo em vez de duplicar o cartão
    if (current && theme === GENERAL_THEME) card = current;
    else if (current?.theme === GENERAL_THEME && !card) card = current;
  }
  const name = (await db.query("select coalesce(name, phone_e164, 'Contacto sem nome') n from contacts where id=$1", [i.contactId])).rows[0].n;

  if (!card) {
    card = (await db.query(
      `insert into leads(organization_id,contact_id,theme,title,environment) values($1,$2,$3,$4,$5) returning *`,
      [orgId, i.contactId, theme, `${name} · ${theme}`, i.environment])).rows[0];
    await audit(db, orgId, "assistant", "lead.created", { leadId: card.id, theme });
  }
  const finalTheme = theme === GENERAL_THEME ? card.theme : theme;
  await db.query(
    `update leads set contact_id=$2, theme=$3, title=$4,
       description = case when coalesce($5,'')='' then description else $5 end,
       intent = coalesce($6,intent), priority = coalesce($7,priority),
       professional_id = coalesce($8, professional_id,
         (select professional_id from call_routing_rules where area=$3 order by priority desc limit 1),
         (select id from professionals where active and $3 = any(areas) order by name limit 1)),
       details = details || $9::jsonb, updated_at=now()
     where id=$1`,
    [card.id, i.contactId, finalTheme, `${name} · ${finalTheme}`, i.description ?? null, i.intent ?? null,
     i.priority ?? null, i.professionalId ?? null, JSON.stringify(i.details ?? {})]);
  await db.query("update calls set lead_id=$2, contact_id=$3 where id=$1", [i.callId, card.id, i.contactId]);
  await autoStage(db, orgId, card.id);
  await notify(db, orgId, "pipeline", card.id);
  return card.id;
}

/** Avança o cartão conforme os factos registados. Nunca recua nem desfaz uma decisão humana. */
export async function autoStage(db: Db, orgId: string, leadId: string) {
  const r = (await db.query(
    `select l.stage, l.theme, l.description, l.intent, l.locked_by_human, c.name, c.phone_e164,
       exists(select 1 from appointments a where a.lead_id=l.id and a.status='confirmed') as booked,
       exists(select 1 from tasks t where t.lead_id=l.id and t.kind in ('callback','escalation') and t.done_at is null) as waiting
     from leads l join contacts c on c.id=l.contact_id where l.id=$1`, [leadId])).rows[0];
  if (!r || r.locked_by_human) return;
  let target = "new";
  if (r.booked) target = "scheduled";
  else if (r.waiting) target = "callback";
  else if (["fornecedor", "nao_relacionado"].includes(r.intent)) target = "closed";
  else if (r.name && r.phone_e164 && r.theme !== GENERAL_THEME && r.description) target = "qualified";
  if (RANK[target] > (RANK[r.stage] ?? 99)) {
    await db.query("update leads set stage=$2, position=extract(epoch from now()), updated_at=now() where id=$1", [leadId, target]);
    await audit(db, orgId, "automation", "lead.stage", { leadId, from: r.stage, to: target });
  }
}
