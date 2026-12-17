"use client";
import { useParams } from "next/navigation";
import { duration, useData, when } from "@/lib/api";
import { Load, Page } from "@/components/ui";

export default function CallDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useData(`/calls/${id}`, ["calls"]);
  if (!data) return <Load data={data} error={error} />;
  const { call, transcript, events, summary, emails } = data;
  const s = summary?.data, m = call.metrics ?? {};
  return (
    <Page title={call.name || call.from_e164 || "Chamada"}
      intro={`${when(call.started_at)} · ${call.environment === "test" ? "Simulação no browser" : "Telefone"} · ${call.status === "active" ? "em curso" : call.outcome || "a processar"}`}>
      {s && <section className="panel space-y-3 text-sm">
        <h2 className="h2">Resumo</h2>
        <p>{s.summary || "Sem conteúdo para resumir."}</p>
        <p className="text-muted">Motivo: {s.motive || "—"} · Tema: {s.area || "—"} · Duração: {duration(s.durationSeconds)} · {s.needsCallback ? "Precisa de retorno" : "Sem retorno pendente"}</p>
        <p className="text-xs text-muted">{summary.method === "llm" ? "Resumo gerado por IA." : "Organizado por regras (o modelo de análise não respondeu ou não está configurado): o texto são as palavras do interlocutor."}</p>
      </section>}
      {emails.length > 0 && <section className="panel text-sm"><h2 className="h2">E-mails</h2>
        {emails.map((e: any) => <p key={e.kind}>{e.kind === "client" ? "Cliente" : "Equipa"} · {e.recipient} · {({ pending: "a enviar", sent: "enviado", failed: "falhou", skipped: "não enviado" } as any)[e.status]}
          {e.error && <span className="text-warn"> ({e.error})</span>}</p>)}</section>}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="panel lg:col-span-2"><h2 className="h2">Transcrição</h2>
          {!transcript.length && <p className="text-sm text-muted">Sem transcrição guardada.</p>}
          <ol className="space-y-3">{transcript.map((t: any, i: number) => <li key={i} className="text-sm">
            <span className="label">{t.speaker === "caller" ? "Interlocutor" : "Assistente"}</span>{t.text}</li>)}</ol>
        </section>
        <section className="panel"><h2 className="h2">Linha temporal</h2>
          <ol className="space-y-2 text-sm">{events.map((e: any, i: number) => <li key={i}>
            <span className="text-muted">{new Date(e.at).toLocaleTimeString("pt-PT")}</span> {e.data.name || e.type}
            {e.data.ok === false && <span className="text-warn"> falhou ({e.data.error})</span>}</li>)}</ol>
          {!events.length && <p className="text-sm text-muted">Sem ações.</p>}
          {m.model && <p className="mt-4 text-xs text-muted">Motor: {m.model}</p>}
          {m.latencySplitMs?.wait != null && <p className="mt-1 text-xs text-muted">Onde pesa (mediana): espera pelo fim da fala {m.latencySplitMs.wait} ms · ações {m.latencySplitMs.action} ms · modelo {m.latencySplitMs.model} ms</p>}
          {m.turns > 0 && <p className="mt-1 text-xs text-muted">Latência mediana {m.latencyMedianMs} ms (máx. {m.latencyMaxMs} ms) · {m.interruptions} interrupções · {m.audioGaps ?? 0} falhas de som</p>}
        </section>
      </div>
    </Page>
  );
}
