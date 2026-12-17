"use client";
import Link from "next/link";
import { api, useData } from "@/lib/api";
import { Field, Form, Load, Page } from "@/components/ui";

const LANGS = [["pt-PT", "Português europeu"], ["pt-BR", "Português do Brasil"], ["en", "Inglês"], ["es", "Espanhol"], ["fr", "Francês"]];
const VOICES = ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"];
const TEXTS = [["greeting", "Saudação inicial ({saudacao} vira bom dia, boa tarde ou boa noite)"], ["after_hours_greeting", "Saudação fora do horário"], ["farewell", "Despedida"], ["preferred_expressions", "Expressões preferidas"],
  ["forbidden_expressions", "Expressões proibidas"], ["silence_behaviour", "Em caso de silêncio"], ["transfer_procedure", "Procedimento de transferência"]];

export default function Assistant() {
  const { data: a, error, reload } = useData("/assistant");
  return (
    <Page title="A minha secretária" intro="Guarde para testar no Simulador. As chamadas reais só usam a versão publicada.">
      <Load data={a} error={error} />
      {a && <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="panel"><Form submit="Guardar rascunho" onSubmit={async (f) => {
          await api("/assistant", "PUT", { ...Object.fromEntries(f), secondary_languages: f.getAll("secondary_languages") });
          await reload();
        }}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Nome"><input name="name" defaultValue={a.name} required className="field" /></Field>
            <Field label="Voz"><select name="voice" defaultValue={a.voice} className="field">{VOICES.map((v) => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Idioma principal"><select name="language" defaultValue={a.language} className="field">{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Formalidade"><select name="formality" defaultValue={a.formality} className="field">{["formal", "neutro", "informal"].map((v) => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Velocidade"><input name="speed" type="number" step="0.05" min="0.5" max="1.5" defaultValue={Number(a.speed)} className="field" /></Field>
            <Field label="Estilo"><input name="style" defaultValue={a.style} className="field" /></Field>
            <Field label="Atender"><select name="answer_mode" defaultValue={a.answer_mode} className="field">
              <option value="always">Todas as chamadas</option><option value="after_hours">Só fora do horário</option><option value="no_answer">Quando ninguém atende (encaminhamento no operador)</option></select></Field>
          </div>
          <fieldset className="text-sm"><legend className="label">Idiomas secundários</legend>{LANGS.map(([v, l]) => <label key={v} className="mr-4 inline-block">
            <input type="checkbox" name="secondary_languages" value={v} defaultChecked={a.secondary_languages.includes(v)} className="mr-1" />{l}</label>)}</fieldset>
          {TEXTS.map(([k, l]) => <Field key={k} label={l}><textarea name={k} defaultValue={a[k]} rows={2} className="field" /></Field>)}
        </Form></div>
        <aside className="panel h-fit space-y-3 text-sm">
          <h2 className="h2">Publicação</h2>
          <p>{a.published_version ? `Versão publicada: ${a.published_version}` : "Ainda não publicada: as chamadas seguem para o número humano."}</p>
          <p className="text-muted">Teste primeiro no <Link href="/simulador" className="underline">Simulador</Link>.</p>
          <Form submit="Publicar rascunho" onSubmit={async () => { await api("/assistant/publish", "POST", {}); await reload(); }}>{null}</Form>
        </aside>
      </div>}
      <Business />
      <Team />
    </Page>
  );
}

function Business() {
  const { data, reload } = useData("/team");
  if (!data) return null;
  const active = data.services.filter((s: any) => s.active), inactive = data.services.filter((s: any) => !s.active);
  return (
    <section className="panel space-y-4"><h2 className="h2">O negócio</h2>
      <Form submit="Guardar" onSubmit={async (f) => { await api("/business", "PUT", Object.fromEntries(f)); await reload(); }}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Nome, como é dito ao telefone"><input name="name" defaultValue={data.organization.name} required className="field" /></Field>
          <Field label="Setor"><select name="sector" defaultValue={data.organization.sector} className="field">
            <option value="geral">Prestador de serviços</option><option value="advocacia">Advocacia (sem aconselhamento jurídico)</option></select></Field>
        </div>
      </Form>
      <div><h3 className="label">Serviços (são também os temas do pipeline)</h3>
        {active.map((s: any) => <div key={s.id} className="flex items-start justify-between gap-3 border-t border-line py-2 text-sm">
          <span><b className="font-medium">{s.name}</b>{s.description && <span className="block text-muted">{s.description}</span>}</span>
          <button className="btn-quiet" onClick={async () => { await api(`/services/${s.id}`, "PATCH", { active: false }); reload(); }}>Desativar</button></div>)}
        {inactive.length > 0 && <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted">{inactive.length} serviço(s) desativado(s)</summary>
          {inactive.map((s: any) => <div key={s.id} className="flex justify-between gap-3 py-1"><span>{s.name}</span>
            <button className="btn-quiet" onClick={async () => { await api(`/services/${s.id}`, "PATCH", { active: true }); reload(); }}>Ativar</button></div>)}</details>}
      </div>
      <Form reset submit="Adicionar serviço" onSubmit={async (f) => { await api("/services", "POST", Object.fromEntries(f)); await reload(); }}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Serviço"><input name="name" required className="field" /></Field>
          <Field label="Duração da reunião (minutos)"><input name="durationMin" type="number" min={5} max={480} defaultValue={30} className="field" /></Field>
          <Field label="Descrição"><input name="description" className="field" /></Field>
          <Field label="Palavras que o identificam, separadas por vírgulas"><input name="keywords" className="field" /></Field>
        </div>
      </Form>
    </section>
  );
}

function Team() {
  const { data, reload } = useData("/team");
  if (!data) return null;
  return (
    <section className="panel"><h2 className="h2">Equipa e especializações</h2>
      {data.professionals.map((p: any) => <p key={p.id} className="flex items-center justify-between gap-2 border-t border-line py-2 text-sm">
        <span className={p.active ? "" : "text-muted line-through"}>{p.name}{p.role_title && ` · ${p.role_title}`} — {p.areas.join(", ") || "sem áreas"}{p.phone_e164 && ` · ${p.phone_e164}`}</span>
        <button className="btn-quiet" onClick={async () => { await api(`/professionals/${p.id}`, "PATCH", { active: !p.active }); reload(); }}>{p.active ? "Desativar" : "Ativar"}</button></p>)}
      <Form reset submit="Adicionar profissional" className="mt-4 space-y-3" onSubmit={async (f) => {
        await api("/professionals", "POST", { name: f.get("name"), roleTitle: f.get("roleTitle"), phone: f.get("phone"), areas: f.getAll("areas") });
        await reload();
      }}>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Nome"><input name="name" required className="field" /></Field>
          <Field label="Cargo"><input name="roleTitle" className="field" /></Field>
          <Field label="Telefone para transferências"><input name="phone" placeholder="+351…" className="field" /></Field>
        </div>
        <fieldset className="text-sm"><legend className="label">Áreas</legend>{data.services.filter((s: any) => s.active).map((s: any) => <label key={s.id} className="mr-4 inline-block">
          <input type="checkbox" name="areas" value={s.name} className="mr-1" />{s.name}</label>)}</fieldset>
      </Form>
    </section>
  );
}
