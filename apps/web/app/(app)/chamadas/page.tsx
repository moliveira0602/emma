"use client";
import Link from "next/link";
import { useState } from "react";
import { duration, useData, when } from "@/lib/api";
import { Empty, Load, Page } from "@/components/ui";

export default function Calls() {
  const [env, setEnv] = useState("");
  const [search, setSearch] = useState("");
  const { data, error } = useData(`/calls?search=${encodeURIComponent(search)}${env ? `&environment=${env}` : ""}`, ["calls"]);
  return (
    <Page title="Chamadas" intro="Histórico e chamadas em curso.">
      <div className="flex flex-wrap gap-2">
        <input className="field max-w-xs" placeholder="Nome, número, tema ou resultado" aria-label="Procurar" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="field max-w-48" aria-label="Ambiente" value={env} onChange={(e) => setEnv(e.target.value)}>
          <option value="">Todos os ambientes</option><option value="live">Produção</option><option value="test">Simulação</option></select>
      </div>
      <Load data={data} error={error} />
      {data && (!data.length ? <Empty>Sem chamadas. Teste a secretária no Simulador.</Empty> :
        <ul className="panel divide-y divide-line !py-1">{data.map((c: any) => <li key={c.id}>
          <Link href={`/chamadas/${c.id}`} className="grid grid-cols-2 gap-2 py-3 text-sm md:grid-cols-5">
            <span>{when(c.started_at)}</span><span>{c.name || c.from_e164 || "Desconhecido"}</span><span className="text-muted">{c.theme || "—"}</span>
            <span>{c.status === "active" ? "Em curso" : c.outcome || "A processar"}</span>
            <span className="text-muted md:text-right">{duration(c.seconds)} {c.environment === "test" && <span className="tag">Simulação</span>}</span>
          </Link></li>)}</ul>)}
    </Page>
  );
}
