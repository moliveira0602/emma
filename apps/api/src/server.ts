import Fastify, { type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  addDocument, audit, autoStage, type Db, getPool, hashPassword, hashToken, indexDocument, newToken, notify,
  searchKnowledge, seedOrganization, mailConfigured, engine, ENGINE_IDS, GEMINI_VOICES, listEngines, liveEngine, signTicket, textProvider, TOOLS, verifyPassword, withOrg,
} from "@emma/core";
import { fetchPublicPage } from "./web-import.ts";

type Auth = { userId: string; orgId: string; role: string; name: string; email: string };
declare module "fastify" { interface FastifyRequest { auth: Auth } }

const id = z.uuid();
const str = (max = 200) => z.string().trim().max(max);
const phone = z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/, "Use o formato internacional, ex.: +351912345678");

export async function buildApi() {
  const app = Fastify({ bodyLimit: 1 << 20, logger: { level: process.env.LOG_LEVEL || "info", redact: ["req.headers.cookie"],
    serializers: { req: (r) => ({ method: r.method, path: r.url.split("?")[0] }) } } });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 8 << 20, files: 1 } });
  await app.register(rateLimit, { max: 600, timeWindow: "1 minute" });
  const webOrigin = process.env.WEB_ORIGIN || "http://localhost:3470";

  app.setErrorHandler((err: any, req, res) => {
    if (err instanceof z.ZodError) return res.code(400).send({ error: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
    if (err.statusCode && err.statusCode < 500) return res.code(err.statusCode).send({ error: err.message });
    if (err.code === "23505") return res.code(409).send({ error: "Já existe um registo igual." });
    if (err.code === "23P01") return res.code(409).send({ error: "Esse horário já está ocupado." });
    req.log.error(err.message);
    return res.code(500).send({ error: "Erro interno" });
  });
  const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

  app.addHook("onRequest", async (req) => {
    // proteção CSRF: pedidos que alteram dados têm de vir da aplicação web
    if (req.method !== "GET" && req.headers.origin && req.headers.origin !== webOrigin) throw fail(403, "Origem não permitida");
    if (req.url.startsWith("/api/auth/") && !req.url.startsWith("/api/auth/me")) return;
    if (req.url === "/api/health") return;
    const token = req.cookies.emma_session;
    const row = token && (await getPool().query(
      `select s.user_id "userId", s.organization_id "orgId", m.role, u.name, u.email from sessions s join users u on u.id=s.user_id
       join memberships m on m.user_id=s.user_id and m.organization_id=s.organization_id where s.token_hash=$1 and s.expires_at>now()`,
      [hashToken(token)])).rows[0];
    if (!row) throw fail(401, "Sessão terminada");
    req.auth = row;
  });
  const org = <T>(req: FastifyRequest, fn: (db: Db) => Promise<T>) => withOrg(req.auth.orgId, fn);
  const admin = (req: FastifyRequest) => { if (req.auth.role === "member") throw fail(403, "Sem permissão"); };
  const rows = (req: FastifyRequest, sql: string, params: unknown[] = []) => org(req, async (db) => (await db.query(sql, params)).rows);
  const own = async (db: Db, table: "professionals" | "contacts" | "leads", value: string) => {
    if (!(await db.query(`select 1 from ${table} where id=$1`, [value])).rowCount) throw fail(404, "Não encontrado");
  };

  async function openSession(res: any, userId: string, orgId: string) {
    const token = newToken();
    await getPool().query("insert into sessions values($1,$2,$3,now()+interval '12 hours')", [hashToken(token), userId, orgId]);
    res.setCookie("emma_session", token, { path: "/", httpOnly: true, sameSite: "lax", secure: webOrigin.startsWith("https"), maxAge: 43200 });
    return { ok: true };
  }

  app.get("/api/health", async () => ({ ok: true }));
  const strict = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
  app.post("/api/auth/register", strict, async (req, res) => {
    if (process.env.ALLOW_REGISTRATION === "false") throw fail(403, "Registo desativado");
    const b = z.object({ organization: str(120).min(2), name: str(120).min(2), email: z.email().toLowerCase(), password: z.string().min(10).max(200) }).parse(req.body);
    if ((await getPool().query("select 1 from users where email=$1", [b.email])).rowCount) throw fail(409, "Este e-mail já está registado.");
    const orgId = randomUUID();
    await withOrg(orgId, async (db) => {
      await db.query("insert into organizations(id,name) values($1,$2)", [orgId, b.organization]);
      await seedOrganization(db, orgId, b.organization);
    });
    const user = await getPool().query("insert into users(email,name,password_hash) values($1,$2,$3) returning id", [b.email, b.name, await hashPassword(b.password)]);
    await getPool().query("insert into memberships values($1,$2,'owner')", [user.rows[0].id, orgId]);
    return openSession(res, user.rows[0].id, orgId);
  });
  app.post("/api/auth/login", strict, async (req, res) => {
    const b = z.object({ email: z.email().toLowerCase(), password: z.string().max(200) }).parse(req.body);
    const u = (await getPool().query("select u.*, m.organization_id from users u join memberships m on m.user_id=u.id where u.email=$1 limit 1", [b.email])).rows[0];
    if (!u || !(await verifyPassword(b.password, u.password_hash))) throw fail(401, "E-mail ou palavra-passe incorretos.");
    return openSession(res, u.id, u.organization_id);
  });
  app.post("/api/auth/logout", async (req, res) => {
    if (req.cookies.emma_session) await getPool().query("delete from sessions where token_hash=$1", [hashToken(req.cookies.emma_session)]);
    res.clearCookie("emma_session", { path: "/" });
    return { ok: true };
  });
  app.get("/api/auth/me", async (req) => ({
    ...req.auth,
    organization: (await rows(req, "select name, sector, timezone, autonomy_level, action_overrides, store_transcripts, retention_days from organizations"))[0],
  }));

  // ---------- visão geral ----------
  app.get("/api/overview", async (req) => org(req, async (db) => {
    const env = z.object({ environment: z.enum(["live", "test"]).default("live") }).parse(req.query).environment;
    const stats = (await db.query(
      `select count(*)::int calls,
         count(*) filter (where status in ('completed','transferred'))::int answered,
         count(*) filter (where status='failed')::int failed,
         count(*) filter (where status='transferred')::int transferred,
         coalesce(avg(extract(epoch from ended_at-started_at)) filter (where ended_at is not null),0)::int avg_seconds,
         (select count(*)::int from appointments where environment=$1 and status='confirmed' and created_at>now()-interval '30 days') appointments,
         (select count(*)::int from leads where environment=$1 and created_at>now()-interval '30 days') leads
       from calls where environment=$1 and started_at>now()-interval '30 days'`, [env])).rows[0];
    const themes = (await db.query("select theme, count(*)::int total from leads where environment=$1 group by 1 order by 2 desc limit 8", [env])).rows;
    const active = (await db.query("select id, from_e164, started_at, environment from calls where status='active' and environment=$1 order by started_at", [env])).rows;
    const tasks = (await db.query("select t.id, t.title, t.kind, t.due_note, t.created_at, t.lead_id from tasks t join leads l on l.id=t.lead_id where t.done_at is null and l.environment=$1 order by t.created_at desc limit 20", [env])).rows;
    const unanswered = (await db.query("select data->>'query' query, at from call_events e join calls c on c.id=e.call_id where e.type='unanswered_question' and c.environment=$1 order by e.at desc limit 8", [env])).rows;
    return { stats, themes, active, tasks, unanswered };
  }));

  // ---------- pipeline ----------
  app.get("/api/pipeline", async (req) => org(req, async (db) => {
    const q = z.object({ environment: z.enum(["live", "test"]).default("live") }).parse(req.query);
    const stages = (await db.query("select key, label from pipeline_stages order by position")).rows;
    const cards = (await db.query(
      `select l.id, l.title, l.theme, l.stage, l.priority, l.description, l.updated_at, l.locked_by_human, c.name, c.name_confirmed, c.phone_e164, p.name professional,
         (select count(*)::int from calls where lead_id=l.id) calls,
         (select count(*)::int from tasks where lead_id=l.id and done_at is null) open_tasks,
         (select min(starts_at) from appointments where lead_id=l.id and status='confirmed' and starts_at>now()) next_appointment
       from leads l join contacts c on c.id=l.contact_id left join professionals p on p.id=l.professional_id
       where l.environment=$1 order by l.position desc limit 500`, [q.environment])).rows;
    return { stages, cards };
  }));
  app.get<{ Params: { id: string } }>("/api/leads/:id", async (req) => org(req, async (db) => {
    const leadId = id.parse(req.params.id);
    const lead = (await db.query(
      `select l.*, c.name contact_name, c.name_confirmed, c.phone_e164, c.email, p.name professional from leads l join contacts c on c.id=l.contact_id
       left join professionals p on p.id=l.professional_id where l.id=$1`, [leadId])).rows[0];
    if (!lead) throw fail(404, "Cartão não encontrado");
    const calls = (await db.query("select c.id, c.started_at, c.status, c.outcome, c.environment, s.data summary, s.method from calls c left join call_summaries s on s.call_id=c.id where c.lead_id=$1 order by c.started_at desc", [leadId])).rows;
    const appointments = (await db.query("select a.id, a.starts_at, a.mode, a.status, p.name professional from appointments a join professionals p on p.id=a.professional_id where a.lead_id=$1 order by a.starts_at desc", [leadId])).rows;
    const tasks = (await db.query("select id, title, kind, due_note, done_at from tasks where lead_id=$1 order by created_at desc", [leadId])).rows;
    await audit(db, req.auth.orgId, req.auth.userId, "lead.read", { leadId });
    return { lead, calls, appointments, tasks };
  }));
  app.patch<{ Params: { id: string } }>("/api/leads/:id", async (req) => org(req, async (db) => {
    const leadId = id.parse(req.params.id);
    const b = z.object({ stage: str(40).optional(), priority: z.enum(["baixa", "normal", "alta", "urgente"]).optional(),
      professionalId: id.nullable().optional(), theme: str(120).min(2).optional(), description: str(1500).optional(), automatic: z.boolean().optional() }).parse(req.body);
    await own(db, "leads", leadId);
    if (b.professionalId) await own(db, "professionals", b.professionalId);
    if (b.stage) {
      if (!(await db.query("select 1 from pipeline_stages where key=$1", [b.stage])).rowCount) throw fail(400, "Etapa desconhecida");
      // uma decisão humana trava a automação neste cartão
      await db.query("update leads set stage=$2, locked_by_human=true, position=extract(epoch from now()) where id=$1", [leadId, b.stage]);
    }
    if (b.description !== undefined) await db.query("update leads set description=$2 where id=$1", [leadId, b.description]);
    if (b.priority) await db.query("update leads set priority=$2 where id=$1", [leadId, b.priority]);
    if (b.professionalId !== undefined) await db.query("update leads set professional_id=$2 where id=$1", [leadId, b.professionalId]);
    if (b.theme) await db.query("update leads set theme=$2, title=(select coalesce(name, phone_e164, 'Contacto sem nome') from contacts where id=leads.contact_id) || ' · ' || $2 where id=$1", [leadId, b.theme]);
    if (b.automatic) { await db.query("update leads set locked_by_human=false where id=$1", [leadId]); await autoStage(db, req.auth.orgId, leadId); }
    await db.query("update leads set updated_at=now() where id=$1", [leadId]);
    await audit(db, req.auth.orgId, req.auth.userId, "lead.update", { leadId, ...b });
    await notify(db, req.auth.orgId, "pipeline", leadId);
    return { ok: true };
  }));
  app.patch<{ Params: { key: string } }>("/api/stages/:key", async (req) => {
    admin(req);
    const b = z.object({ label: str(40).min(2) }).parse(req.body);
    await rows(req, "update pipeline_stages set label=$2 where key=$1", [req.params.key, b.label]);
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/tasks/:id/done", async (req) => org(req, async (db) => {
    const t = (await db.query("update tasks set done_at=now() where id=$1 and done_at is null returning lead_id", [id.parse(req.params.id)])).rows[0];
    if (t?.lead_id) await notify(db, req.auth.orgId, "pipeline", t.lead_id);
    return { ok: true };
  }));

  // ---------- chamadas e contactos ----------
  app.get("/api/calls", async (req) => {
    const q = z.object({ environment: z.enum(["live", "test"]).optional(), search: str(100).optional() }).parse(req.query);
    return rows(req,
      `select c.id, c.environment, c.transport, c.status, c.outcome, c.started_at, c.from_e164,
         extract(epoch from coalesce(c.ended_at,now())-c.started_at)::int seconds, ct.name, l.theme
       from calls c left join contacts ct on ct.id=c.contact_id left join leads l on l.id=c.lead_id
       where ($1::text is null or c.environment=$1)
         and ($2::text is null or concat_ws(' ', ct.name, c.from_e164, l.theme, c.outcome) ilike '%'||$2||'%')
       order by c.started_at desc limit 200`, [q.environment ?? null, q.search || null]);
  });
  app.get<{ Params: { id: string } }>("/api/calls/:id", async (req) => org(req, async (db) => {
    const callId = id.parse(req.params.id);
    const call = (await db.query("select c.*, ct.name from calls c left join contacts ct on ct.id=c.contact_id where c.id=$1", [callId])).rows[0];
    if (!call) throw fail(404, "Chamada não encontrada");
    const transcript = (await db.query("select speaker, text, at from call_transcripts where call_id=$1 order by at, id", [callId])).rows;
    const events = (await db.query("select type, data, at from call_events where call_id=$1 order by id", [callId])).rows;
    const summary = (await db.query("select data, method from call_summaries where call_id=$1", [callId])).rows[0] ?? null;
    await audit(db, req.auth.orgId, req.auth.userId, "call.read", { callId });
    const emails = (await db.query("select kind, recipient, status, error from email_outbox where call_id=$1 order by kind", [callId])).rows;
    return { call, transcript, events, summary, emails };
  }));
  app.get("/api/contacts", async (req) => rows(req,
    `select c.id, c.name, c.name_confirmed, c.phone_e164, c.email, c.is_client, c.created_at,
       (select count(*)::int from calls where contact_id=c.id) calls,
       (select string_agg(distinct theme, ', ') from leads where contact_id=c.id) themes
     from contacts c order by c.updated_at desc limit 500`));
  app.patch<{ Params: { id: string } }>("/api/contacts/:id", async (req) => org(req, async (db) => {
    const contactId = id.parse(req.params.id);
    const b = z.object({ name: str(120).min(1).optional(), email: z.email().optional(), isClient: z.boolean().optional(), nameConfirmed: z.literal(true).optional() }).parse(req.body);
    // um nome escrito ou validado por uma pessoa deixa de estar por confirmar
    await db.query("update contacts set name=coalesce($2,name), email=coalesce($3,email), is_client=coalesce($4,is_client), name_confirmed=name_confirmed or $5, updated_at=now() where id=$1",
      [contactId, b.name ?? null, b.email ?? null, b.isClient ?? null, !!b.name || !!b.nameConfirmed]);
    if (b.name || b.nameConfirmed) {
      await db.query("update leads set title=$2 || ' · ' || theme, updated_at=now() where contact_id=$1 and $2::text is not null",
        [contactId, (await db.query("select name from contacts where id=$1", [contactId])).rows[0]?.name ?? null]);
      await notify(db, req.auth.orgId, "pipeline", contactId);
    }
    return { ok: true };
  }));
  // RGPD: exportação e eliminação
  app.get<{ Params: { id: string } }>("/api/contacts/:id/export", async (req, res) => {
    admin(req);
    const contactId = id.parse(req.params.id);
    const data = await org(req, async (db) => {
      const q = async (sql: string) => (await db.query(sql, [contactId])).rows;
      await audit(db, req.auth.orgId, req.auth.userId, "contact.export", { contactId });
      return {
        contact: (await q("select * from contacts where id=$1"))[0], cards: await q("select * from leads where contact_id=$1"),
        calls: await q("select * from calls where contact_id=$1"),
        transcripts: await q("select t.* from call_transcripts t join calls c on c.id=t.call_id where c.contact_id=$1"),
        summaries: await q("select s.* from call_summaries s join calls c on c.id=s.call_id where c.contact_id=$1"),
        appointments: await q("select * from appointments where contact_id=$1"),
      };
    });
    res.header("content-disposition", `attachment; filename="contacto-${contactId}.json"`);
    return data;
  });
  app.delete<{ Params: { id: string } }>("/api/contacts/:id", async (req) => {
    admin(req);
    const contactId = id.parse(req.params.id);
    await org(req, async (db) => {
      await db.query("delete from calls where contact_id=$1", [contactId]);
      await db.query("delete from contacts where id=$1", [contactId]);
      await audit(db, req.auth.orgId, req.auth.userId, "contact.delete", { contactId });
      await notify(db, req.auth.orgId, "pipeline");
    });
    return { ok: true };
  });

  // ---------- agenda e equipa ----------
  app.get("/api/agenda", async (req) => rows(req,
    `select a.id, a.starts_at, a.ends_at, a.mode, a.status, a.environment, a.lead_id, p.name professional, c.name contact
     from appointments a join professionals p on p.id=a.professional_id join contacts c on c.id=a.contact_id
     where a.ends_at > now() - interval '1 day' order by a.starts_at limit 300`));
  app.patch<{ Params: { id: string } }>("/api/appointments/:id", async (req) => org(req, async (db) => {
    const b = z.object({ status: z.enum(["cancelled", "done"]) }).parse(req.body);
    const a = (await db.query("update appointments set status=$2 where id=$1 returning lead_id", [id.parse(req.params.id), b.status])).rows[0];
    if (a?.lead_id && b.status === "done") await db.query("update leads set stage='done' where id=$1 and stage in ('new','qualified','callback','scheduled')", [a.lead_id]);
    await notify(db, req.auth.orgId, "pipeline");
    return { ok: true };
  }));
  app.get("/api/team", async (req) => org(req, async (db) => ({
    organization: (await db.query("select name, sector from organizations")).rows[0],
    professionals: (await db.query("select id, name, role_title, areas, phone_e164, email, active from professionals order by name")).rows,
    services: (await db.query("select id, name, description, duration_min, active from services order by name")).rows,
    hours: (await db.query("select weekday, start_min, end_min from business_hours where professional_id is null order by 1,2")).rows,
    blocks: (await db.query("select id, starts_at, ends_at, reason from calendar_blocks where ends_at>now() order by starts_at")).rows,
  })));
  app.put("/api/business", async (req) => {
    admin(req);
    const b = z.object({ name: str(120).min(2), sector: z.enum(["advocacia", "geral"]) }).parse(req.body);
    await org(req, async (db) => {
      await db.query("update organizations set name=$1, sector=$2", [b.name, b.sector]);
      await audit(db, req.auth.orgId, req.auth.userId, "business.update", b);
    });
    return { ok: true };
  });
  app.post("/api/services", async (req) => {
    admin(req);
    const b = z.object({ name: str(120).min(2), description: str(500).default(""), durationMin: z.coerce.number().int().min(5).max(480).default(30), keywords: str(500).default("") }).parse(req.body);
    const keywords = b.keywords.split(",").map((k) => k.trim()).filter(Boolean);
    await rows(req, "insert into services(organization_id,name,description,duration_min,keywords) values($1,$2,$3,$4,$5)",
      [req.auth.orgId, b.name, b.description, b.durationMin, keywords.length ? keywords : [b.name]]);
    return { ok: true };
  });
  app.patch<{ Params: { id: string } }>("/api/services/:id", async (req) => {
    admin(req);
    const b = z.object({ active: z.boolean() }).parse(req.body);
    await rows(req, "update services set active=$2 where id=$1", [id.parse(req.params.id), b.active]);
    return { ok: true };
  });
  app.post("/api/professionals", async (req) => {
    admin(req);
    const b = z.object({ name: str(120).min(2), roleTitle: str(80).default(""), areas: z.array(str(120)).max(20), phone: phone.or(z.literal("")).optional() }).parse(req.body);
    await rows(req, "insert into professionals(organization_id,name,role_title,areas,phone_e164) values($1,$2,$3,$4,$5)",
      [req.auth.orgId, b.name, b.roleTitle, b.areas, b.phone || null]);
    return { ok: true };
  });
  app.patch<{ Params: { id: string } }>("/api/professionals/:id", async (req) => {
    admin(req);
    const b = z.object({ active: z.boolean() }).parse(req.body);
    await rows(req, "update professionals set active=$2 where id=$1", [id.parse(req.params.id), b.active]);
    return { ok: true };
  });
  app.put("/api/hours", async (req) => {
    admin(req);
    const b = z.array(z.object({ weekday: z.number().int().min(1).max(7), start_min: z.number().int().min(0).max(1439), end_min: z.number().int().min(1).max(1440) })
      .refine((h) => h.end_min > h.start_min, "o fim tem de ser depois do início")).max(30).parse(req.body);
    await org(req, async (db) => {
      await db.query("delete from business_hours where professional_id is null");
      for (const h of b) await db.query("insert into business_hours(organization_id,weekday,start_min,end_min) values($1,$2,$3,$4)", [req.auth.orgId, h.weekday, h.start_min, h.end_min]);
    });
    return { ok: true };
  });
  app.post("/api/blocks", async (req) => {
    const b = z.object({ from: z.iso.date(), to: z.iso.date(), reason: str(120) }).parse(req.body);
    if (b.to < b.from) throw fail(400, "A data final é anterior à inicial.");
    await rows(req, `insert into calendar_blocks(organization_id,starts_at,ends_at,reason)
      select $1, $2::date::timestamp at time zone timezone, ($3::date + 1)::timestamp at time zone timezone, $4 from organizations`,
      [req.auth.orgId, b.from, b.to, b.reason]);
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/api/blocks/:id", async (req) => {
    await rows(req, "delete from calendar_blocks where id=$1", [id.parse(req.params.id)]);
    return { ok: true };
  });

  // ---------- assistente e definições ----------
  app.get("/api/assistant", async (req) => (await rows(req, "select * from assistants"))[0]);
  const assistantSchema = z.object({
    name: str(60).min(2), voice: z.enum(["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"]),
    language: z.enum(["pt-PT", "pt-BR", "en", "es", "fr"]), secondary_languages: z.array(z.enum(["pt-PT", "pt-BR", "en", "es", "fr"])),
    formality: z.enum(["formal", "neutro", "informal"]), speed: z.coerce.number().min(0.5).max(1.5), style: str(200),
    greeting: str(400).min(5), after_hours_greeting: str(400), farewell: str(300), preferred_expressions: str(500), forbidden_expressions: str(500),
    silence_behaviour: str(400), transfer_procedure: str(400), answer_mode: z.enum(["always", "after_hours", "no_answer"]),
  });
  app.put("/api/assistant", async (req) => {
    admin(req);
    const b = assistantSchema.parse(req.body);
    const keys = Object.keys(b) as (keyof typeof b)[];
    await rows(req, `update assistants set ${keys.map((k, i) => `${k}=$${i + 1}`).join(",")}, updated_at=now()`, keys.map((k) => b[k]));
    return { ok: true };
  });
  app.post("/api/assistant/publish", async (req) => {
    admin(req);
    await org(req, async (db) => {
      const a = (await db.query("select * from assistants for update")).rows[0];
      const version = (await db.query("select coalesce(max(version),0)+1 v from assistant_versions")).rows[0].v;
      await db.query("insert into assistant_versions(organization_id,assistant_id,version,config,published_by) values($1,$2,$3,$4,$5)",
        [req.auth.orgId, a.id, version, JSON.stringify(a), req.auth.userId]);
      await db.query("update assistants set published_version=$1", [version]);
      await audit(db, req.auth.orgId, req.auth.userId, "assistant.publish", { version });
    });
    return { ok: true };
  });
  app.get("/api/settings", async (req) => org(req, async (db) => ({
    organization: (await db.query("select name, timezone, autonomy_level, action_overrides, store_transcripts, retention_days, team_email, email_team, email_client from organizations")).rows[0],
    actions: Object.entries(TOOLS).filter(([n]) => n !== "end_call").map(([name, t]) => ({ name, description: t.description, level: t.level })),
    numbers: (await db.query("select e164, provider, label, fallback_e164 from phone_numbers")).rows,
    integrations: {
      email: mailConfigured(),
      voiceProvider: !!engine(liveEngine()).key, liveEngine: engine(liveEngine()).label,
      telephony: !!(process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_ACCOUNT_SID && process.env.PUBLIC_VOICE_URL),
      analysis: !!textProvider()?.analysisModel, textProvider: textProvider()?.name ?? null,
    },
  })));
  app.put("/api/settings", async (req) => {
    admin(req);
    const b = z.object({ autonomy_level: z.number().int().min(1).max(3), action_overrides: z.record(z.string(), z.boolean()),
      store_transcripts: z.boolean(), retention_days: z.number().int().min(1).max(3650) }).parse(req.body);
    await org(req, async (db) => {
      await db.query("update organizations set autonomy_level=$1, action_overrides=$2, store_transcripts=$3, retention_days=$4",
        [b.autonomy_level, JSON.stringify(b.action_overrides), b.store_transcripts, b.retention_days]);
      await audit(db, req.auth.orgId, req.auth.userId, "settings.update", b);
    });
    return { ok: true };
  });

  // ---------- conhecimento ----------
  app.put("/api/notifications-email", async (req) => {
    admin(req);
    const b = z.object({ team_email: z.email().or(z.literal("")), email_team: z.boolean(), email_client: z.boolean() }).parse(req.body);
    await org(req, async (db) => {
      await db.query("update organizations set team_email=$1, email_team=$2, email_client=$3", [b.team_email || null, b.email_team, b.email_client]);
      await audit(db, req.auth.orgId, req.auth.userId, "email_settings.update", b);
    });
    return { ok: true };
  });

  app.get("/api/knowledge", async (req) => rows(req,
    `select d.id, d.title, d.content, d.version, d.status, d.updated_at, s.type, s.origin from knowledge_documents d
     join knowledge_sources s on s.id=d.source_id order by d.updated_at desc`));
  const doc = z.object({ type: z.enum(["manual", "qa", "text"]).default("manual"), title: str(200).min(2), content: str(60_000).min(10) });
  app.post("/api/knowledge", async (req) => {
    const b = doc.parse(req.body);
    await org(req, (db) => addDocument(db, req.auth.orgId, { ...b, origin: req.auth.name }));
    return { ok: true };
  });
  app.post("/api/knowledge/website", strict, async (req) => {
    admin(req);
    const { url } = z.object({ url: z.url() }).parse(req.body);
    const page = await fetchPublicPage(url).catch((e) => { throw fail(400, e.message); });
    await org(req, (db) => addDocument(db, req.auth.orgId, { type: "website", origin: page.url, title: page.title, content: page.text }));
    return { ok: true };
  });
  app.post("/api/knowledge/file", async (req) => {
    const file = await req.file();
    if (!file) throw fail(400, "Falta o ficheiro");
    const buf = await file.toBuffer();
    let text: string;
    if (buf.subarray(0, 4).toString() === "%PDF") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      text = (await extractText(await getDocumentProxy(new Uint8Array(buf)), { mergePages: true })).text;
    } else if (/\.(txt|md)$/i.test(file.filename)) text = buf.toString("utf8");
    else throw fail(400, "Só são aceites ficheiros PDF, TXT ou MD.");
    if (text.trim().length < 10) throw fail(400, "Não foi possível extrair texto (um PDF digitalizado precisa de OCR).");
    await org(req, (db) => addDocument(db, req.auth.orgId, { type: buf[0] === 37 ? "pdf" : "text", origin: file.filename, title: file.filename, content: text.slice(0, 200_000) }));
    return { ok: true };
  });
  app.patch<{ Params: { id: string } }>("/api/knowledge/:id", async (req) => {
    admin(req);
    const docId = id.parse(req.params.id);
    const b = z.object({ status: z.enum(["pending", "approved", "rejected"]).optional(), content: str(200_000).min(10).optional() }).parse(req.body);
    await org(req, async (db) => {
      if (b.content) {
        // conteúdo alterado volta a precisar de aprovação
        const d = (await db.query("update knowledge_documents set content=$2, version=version+1, status='pending', approved_by=null, approved_at=null, updated_at=now() where id=$1 returning title", [docId, b.content])).rows[0];
        if (d) await indexDocument(db, req.auth.orgId, docId, d.title, b.content);
      }
      if (b.status) await db.query("update knowledge_documents set status=$2, approved_by=case when $2='approved' then $3::uuid end, approved_at=case when $2='approved' then now() end, updated_at=now() where id=$1", [docId, b.status, req.auth.userId]);
      await audit(db, req.auth.orgId, req.auth.userId, "knowledge.update", { docId, status: b.status, edited: !!b.content });
    });
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/api/knowledge/:id", async (req) => {
    admin(req);
    await rows(req, "delete from knowledge_sources where id=(select source_id from knowledge_documents where id=$1)", [id.parse(req.params.id)]);
    return { ok: true };
  });
  app.get("/api/knowledge/search", async (req) => org(req, (db) => searchKnowledge(db, z.object({ q: str(300).min(2) }).parse(req.query).q)));

  // ---------- simulador e tempo real ----------
  app.post("/api/simulator/ticket", async (req) => {
    const b = z.object({ from: phone.or(z.literal("")).optional(), engine: z.enum(ENGINE_IDS).default("openai"), voice: z.enum(GEMINI_VOICES).optional(), hours: z.enum(["auto", "open", "closed"]).default("auto") }).parse(req.body ?? {});
    const e = engine(b.engine);
    return {
      ticket: signTicket({ kind: "simulator", orgId: req.auth.orgId, from: b.from || undefined, engine: b.engine, voice: b.voice, hours: b.hours }, 60),
      url: (process.env.PUBLIC_VOICE_WS || "ws://localhost:3472") + "/browser",
      available: !!e.key, envKey: e.envKey,
    };
  });
  app.get("/api/simulator/engines", async (req) => ({
    engines: listEngines(), voices: GEMINI_VOICES,
    // só chamadas de simulação em que houve pelo menos uma resposta
    results: await rows(req, `select metrics->>'engine' engine, count(*)::int calls,
        round(avg((metrics->>'latencyMedianMs')::numeric))::int latency_ms,
        coalesce(sum((metrics->>'interruptions')::int),0)::int interruptions,
        coalesce(sum((metrics->>'toolFailures')::int),0)::int failures,
        round(avg(extract(epoch from ended_at-started_at)))::int seconds
      from calls where environment='test' and (metrics->>'turns')::int > 0 group by 1`),
  }));

  const clients = new Map<string, Set<(d: string) => void>>();
  const listener = await getPool().connect();
  await listener.query("listen emma_events");
  listener.on("notification", (n) => {
    const e = JSON.parse(n.payload!);
    clients.get(e.orgId)?.forEach((send) => send(JSON.stringify({ topic: e.topic, id: e.id })));
  });
  app.addHook("onClose", async () => listener.release(true));
  app.get("/api/events", (req, res) => {
    res.hijack();
    res.raw.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" });
    res.raw.write(": ligado\n\n");
    const set = clients.get(req.auth.orgId) ?? new Set();
    clients.set(req.auth.orgId, set);
    const send = (d: string) => res.raw.write(`data: ${d}\n\n`);
    set.add(send);
    const beat = setInterval(() => res.raw.write(": .\n\n"), 20_000);
    req.raw.on("close", () => { clearInterval(beat); set.delete(send); });
  });
  return app;
}

if (process.argv[1]?.endsWith("server.ts")) {
  const app = await buildApi();
  await app.listen({ port: Number(process.env.API_PORT || 3471), host: process.env.HOST || "127.0.0.1" });
}
