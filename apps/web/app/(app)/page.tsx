"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useData, when } from "@/lib/api";
import { Empty, EnvSwitch, Load, Page } from "@/components/ui";

export default function Overview() {
  const [env, setEnv] = useState<"live" | "test">("live");
  const { data, error, reload } = useData(`/overview?environment=${env}`, ["calls", "pipeline", "agenda"]);
  const s = data?.stats;
  const max = Math.max(1, ...(data?.themes ?? []).map((t: any) => t.total));
  return (
    <Page title="Visão geral" intro="Últimos 30 dias. Só são contados registos reais deste ambiente." actions={<EnvSwitch value={env} onChange={setEnv} />}>
      <Load data={data} error={error} />
      {data && <>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
          {[["Chamadas", s.calls], ["Atendidas", s.answered], ["Falhadas", s.failed], ["Transferidas", s.transferred],
            ["Duração média", `${Math.floor(s.avg_seconds / 60)} min ${s.avg_seconds % 60} s`], ["Cartões novos", s.leads], ["Consultas marcadas", s.appointments], ["Em curso", data.active.length]]
            .map(([k, v]) => <div key={k} className="bg-surface p-4"><dt className="label">{k}</dt><dd className="font-serif text-2xl">{v}</dd></div>)}
        </dl>
        {data.active.length > 0 && <section className="panel"><h2 className="h2">Chamadas em direto</h2>
          {data.active.map((c: any) => <Link key={c.id} href={`/chamadas/${c.id}`} className="flex items-center gap-4 py-2 text-sm">
            <span className="wave" aria-hidden><span /><span /><span /><span /><span /></span>
            {c.from_e164 || "Número não identificado"} <span className="tag">{c.environment === "test" ? "Simulação" : "Telefone"}</span>
            <span className="text-muted">desde {when(c.started_at)}</span></Link>)}
        </section>}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="panel"><h2 className="h2">Ações pendentes</h2>
            {!data.tasks.length && <p className="text-sm text-muted">Nada por tratar.</p>}
            <ul className="divide-y divide-line">{data.tasks.map((t: any) => <li key={t.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span>{t.title}<span className="block text-xs text-muted">{when(t.created_at)}{t.due_note ? ` · preferência: ${t.due_note}` : ""}</span></span>
              <button className="btn-quiet" onClick={async () => { await api(`/tasks/${t.id}/done`, "POST"); reload(); }}>Feito</button>
            </li>)}</ul>
          </section>
          <section className="panel"><h2 className="h2">Temas mais frequentes</h2>
            {!data.themes.length && <p className="text-sm text-muted">Ainda sem pedidos.</p>}
            {data.themes.map((t: any) => <div key={t.theme} className="mb-2 text-sm">
              <div className="flex justify-between"><span>{t.theme}</span><span className="text-muted">{t.total}</span></div>
              <div className="h-1.5 rounded bg-line"><div className="h-1.5 rounded bg-deep" style={{ width: `${(t.total / max) * 100}%` }} /></div>
            </div>)}
          </section>
        </div>
        <section><h2 className="h2">Perguntas sem resposta</h2>
          {!data.unanswered.length ? <Empty>Quando a assistente não encontrar informação aprovada, a pergunta aparece aqui.</Empty> :
            <ul className="panel space-y-1 text-sm">{data.unanswered.map((u: any, i: number) => <li key={i}>“{u.query}” <Link className="text-muted underline" href="/conhecimento">acrescentar resposta</Link></li>)}</ul>}
        </section>
      </>}
    </Page>
  );
}
