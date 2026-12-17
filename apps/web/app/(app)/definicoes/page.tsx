"use client";
import { api, useData } from "@/lib/api";
import { Field, Form, Load, Page } from "@/components/ui";

const DAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const min = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));

export default function Settings() {
  const { data, error, reload } = useData("/settings");
  const team = useData("/team");
  if (!data) return <Load data={data} error={error} />;
  const o = data.organization;
  const state = (on: boolean) => <span className={`tag ${on ? "bg-active" : ""}`}>{on ? "Configurado" : "Por configurar"}</span>;
  return (
    <Page title="Definições">
      <section className="panel space-y-2 text-sm"><h2 className="h2">Ligações</h2>
        <p>Motor de voz das chamadas reais ({data.integrations.liveEngine}) {state(data.integrations.voiceProvider)}</p>
        <p>Telefonia (Twilio) {state(data.integrations.telephony)}</p>
        <p>Resumo por IA {state(data.integrations.analysis)}{data.integrations.textProvider === "openrouter" && " via OpenRouter"}</p>
        <p>Envio de e-mail (SMTP) {state(data.integrations.email)}</p>
        <p>Números: {data.numbers.length ? data.numbers.map((n: any) => n.e164).join(", ") : "nenhum associado"}</p>
        <p className="text-xs text-muted">“Configurado” indica que existem credenciais, não que foram testadas. Ver docs/TELEFONIA.md.</p>
      </section>
      <section className="panel"><h2 className="h2">E-mails depois da chamada</h2>
        <Form submit="Guardar" onSubmit={async (f) => {
          await api("/notifications-email", "PUT", { team_email: f.get("team_email"), email_team: f.get("email_team") === "on", email_client: f.get("email_client") === "on" });
          await reload();
        }}>
          <Field label="E-mail da equipa"><input type="email" name="team_email" defaultValue={o.team_email ?? ""} className="field max-w-md" /></Field>
          <label className="block text-sm"><input type="checkbox" name="email_team" defaultChecked={o.email_team} className="mr-2" />Enviar à equipa o resumo de cada chamada</label>
          <label className="block text-sm"><input type="checkbox" name="email_client" defaultChecked={o.email_client} className="mr-2" />Enviar confirmação ao cliente (a assistente pede e confirma o endereço)</label>
          {!data.integrations.email && <p className="text-xs text-warn">Ainda nada é enviado: falta configurar o SMTP no ficheiro .env.</p>}
        </Form>
      </section>
      <section className="panel"><h2 className="h2">Horário de atendimento</h2>
        {team.data && <Form submit="Guardar horário" onSubmit={async (f) => {
          const rows = DAYS.flatMap((_, i) => [0, 1].map((p) => ({ weekday: i + 1, from: f.get(`a${i}${p}`) as string, to: f.get(`b${i}${p}`) as string })))
            .filter((r) => r.from && r.to).map((r) => ({ weekday: r.weekday, start_min: min(r.from), end_min: min(r.to) }));
          await api("/hours", "PUT", rows);
          await team.reload();
        }}>
          {DAYS.map((day, i) => <div key={day} className="flex flex-wrap items-center gap-2 text-sm"><span className="w-20">{day}</span>
            {[0, 1].map((p) => { const h = team.data.hours.filter((x: any) => x.weekday === i + 1)[p]; return <span key={p} className="mr-3 flex items-center gap-1">
              <input type="time" name={`a${i}${p}`} defaultValue={h ? hm(h.start_min) : ""} className="field !w-28" aria-label={`${day}, início ${p + 1}`} />–
              <input type="time" name={`b${i}${p}`} defaultValue={h ? hm(Math.min(h.end_min, 1439)) : ""} className="field !w-28" aria-label={`${day}, fim ${p + 1}`} /></span>; })}
          </div>)}
        </Form>}
      </section>
      <section className="panel"><h2 className="h2">Autonomia e privacidade</h2>
        <Form submit="Guardar" onSubmit={async (f) => {
          const level = Number(f.get("level"));
          // guarda-se apenas o que difere do nível escolhido
          const overrides = Object.fromEntries(data.actions.map((a: any) => [a.name, f.get(a.name) === "on", a.level <= level] as const)
            .filter(([, on, def]: any) => on !== def).map(([n, on]: any) => [n, on]));
          await api("/settings", "PUT", { autonomy_level: level, action_overrides: level !== o.autonomy_level ? {} : overrides,
            store_transcripts: f.get("store") === "on", retention_days: Number(f.get("retention")) });
          await reload();
        }}>
          <Field label="Nível de autonomia"><select name="level" defaultValue={o.autonomy_level} className="field max-w-md">
            <option value={1}>1 · Receção: recolhe e encaminha</option><option value={2}>2 · Secretariado: também marca consultas</option><option value={3}>3 · Operação assistida</option></select></Field>
          <fieldset key={o.autonomy_level + JSON.stringify(o.action_overrides)} className="grid gap-1 text-sm md:grid-cols-2"><legend className="label">Permissões por ação (mudar o nível repõe as predefinições)</legend>
            {data.actions.map((a: any) => <label key={a.name} title={a.description}><input type="checkbox" name={a.name} className="mr-2"
              defaultChecked={o.action_overrides[a.name] ?? a.level <= o.autonomy_level} />{a.name}</label>)}</fieldset>
          <label className="block text-sm"><input type="checkbox" name="store" defaultChecked={o.store_transcripts} className="mr-2" />Guardar transcrições (a assistente informa o interlocutor)</label>
          <Field label="Eliminar chamadas ao fim de (dias)"><input type="number" name="retention" min={1} max={3650} defaultValue={o.retention_days} className="field max-w-32" /></Field>
          <p className="text-xs text-muted">A gravação de áudio não está implementada: nenhuma chamada é gravada.</p>
        </Form>
      </section>
    </Page>
  );
}
