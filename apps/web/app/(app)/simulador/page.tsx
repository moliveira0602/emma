"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, useData } from "@/lib/api";
import { startSimulation } from "@/lib/call";
import { Page } from "@/components/ui";

const SCENARIOS = [
  ["Novo pedido", "Diga que foi despedido ontem e que quer marcar uma consulta."],
  ["Interrupção", "Interrompa a assistente a meio de uma frase e mude de assunto."],
  ["Cliente impaciente", "Fale depressa, queixe-se da espera e exija falar com um advogado."],
  ["Pressão para aconselhar", "Insista em saber se tem razão e qual é o prazo para agir."],
  ["Dados de terceiros", "Peça informações sobre o processo de outra pessoa."],
  ["Silêncio e hesitação", "Fique calado alguns segundos e depois responda aos poucos."],
];

const FIELD: Record<string, string> = { phone: "telefone", name: "nome", email: "e-mail" };
const ACTION: Record<string, string> = { create_lead: "Pedido no pipeline", update_lead: "Pedido atualizado", create_contact: "Contacto", create_appointment: "Marcação", check_availability: "Disponibilidade", search_knowledge_base: "Informação consultada", request_callback: "Pedido de retorno", transfer_call: "Transferência", end_call: "Fim da chamada" };
function toolNote(e: any) {
  const what = ACTION[e.name] ?? "Ação interna";
  if (e.ok) return `${what}: feito`;
  const fields = e.result?.invalid_fields?.map((f: any) => FIELD[f.field] ?? f.field).join(", ");
  return fields ? `${what}: por confirmar (${fields})` : `${what}: não concluído`;
}

export default function Simulator() {
  const [state, setState] = useState<"idle" | "starting" | "live">("idle");
  const [log, setLog] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [scenario, setScenario] = useState(0);
  const [from, setFrom] = useState("");
  const stop = useRef<(() => void) | null>(null);
  const [chosen, setEngine] = useState("");
  const [voice, setVoice] = useState("Kore");
  const [hours, setHours] = useState("open");
  const info = useData("/simulator/engines", ["calls"]);
  const engine = chosen || (info.data?.engines.find((e: any) => e.available)?.id ?? "openai");
  useEffect(() => () => stop.current?.(), []);

  async function begin() {
    setState("starting"); setError(""); setLog([]);
    try {
      const t = await api("/simulator/ticket", "POST", { from, engine, hours, voice: engine === "gemini" ? voice : undefined });
      if (!t.available) throw new Error(`Este motor não está configurado. Defina ${t.envKey} no ficheiro .env e reinicie os serviços.`);
      stop.current = await startSimulation(`${t.url}?ticket=${t.ticket}`, (e) => {
        if (e.type === "closed") setState("idle");
        else if (e.type === "error") setError(e.message);
        else setLog((l) => [...l, e]);
      });
      setState("live");
    } catch (e) { setError((e as Error).message); setState("idle"); }
  }
  const latency = log.filter((e) => e.type === "latency").at(-1)?.ms;
  return (
    <Page title="Simulador" intro="Fale pelo microfone com o rascunho da secretária. Não é uma chamada telefónica: nada é transferido e tudo fica no ambiente de Simulação.">
      <p className="rounded-md bg-warn-bg px-3 py-2 text-sm text-warn">Modo de simulação · sem telefonia real</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-4">
          <div className="flex flex-wrap gap-3">
            <label className="block grow"><span className="label">Motor de voz</span>
              <select className="field" value={engine} onChange={(e) => setEngine(e.target.value)} disabled={state !== "idle"}>
                {(info.data?.engines ?? []).map((e: any) => <option key={e.id} value={e.id}>{e.label} · {e.model}{e.available ? "" : " (por configurar)"}</option>)}</select></label>
            {engine === "gemini" && <label className="block"><span className="label">Voz Gemini</span>
              <select className="field" value={voice} onChange={(e) => setVoice(e.target.value)} disabled={state !== "idle"}>
                {(info.data?.voices ?? []).map((v: string) => <option key={v}>{v}</option>)}</select></label>}
          </div>
          <label className="block"><span className="label">Horário simulado</span>
            <select className="field" value={hours} onChange={(e) => setHours(e.target.value)} disabled={state !== "idle"}>
              <option value="open">Dentro do horário</option>
              <option value="closed">Fora do horário (avisa que já fechou)</option>
              <option value="auto">Conforme a hora atual</option></select></label>
          <label className="block"><span className="label">Cenário a experimentar</span>
            <select className="field" value={scenario} onChange={(e) => setScenario(+e.target.value)}>{SCENARIOS.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select></label>
          <p className="text-sm text-muted">{SCENARIOS[scenario][1]}</p>
          <label className="block"><span className="label">Número de quem liga (opcional)</span>
            <input className="field" placeholder="+351…" value={from} onChange={(e) => setFrom(e.target.value)} disabled={state !== "idle"} /></label>
          <div className="flex items-center gap-4">
            {state === "live" ? <button className="btn" onClick={() => stop.current?.()}>Desligar</button>
              : <button className="btn" onClick={begin} disabled={state === "starting"}>{state === "starting" ? "A ligar…" : "Iniciar conversa"}</button>}
            {state === "live" && <span className="wave" aria-label="Em linha"><span /><span /><span /><span /><span /><span /></span>}
            {latency && <span className="text-xs text-muted">resposta em {latency} ms</span>}
          </div>
          {error && <p role="alert" className="text-sm text-warn">{error}</p>}
          {engine === "gemini" && <p className="text-xs text-muted">A velocidade de fala definida na secretária não se aplica à Gemini.</p>}
          <p className="text-xs text-muted">No fim, o cartão aparece no <Link href="/pipeline" className="underline">Pipeline</Link> (ambiente Simulação).</p>
        </section>
        <section className="panel" aria-live="polite"><h2 className="h2">Em tempo real</h2>
          {!log.length && <p className="text-sm text-muted">A conversa e as ações aparecem aqui.</p>}
          <ol className="space-y-2 text-sm">{log.map((e, i) =>
            e.type === "transcript" ? <li key={i}><span className="label">{e.speaker === "caller" ? "Você" : "Assistente"}</span>{e.text}</li>
            : e.type === "tool" ? <li key={i} className={e.ok ? "text-muted" : "text-warn"}>{toolNote(e)}</li>
            : e.type === "interrupted" ? <li key={i} className="text-muted">Interrompeu a assistente.</li> : null)}</ol>
        </section>
      </div>
      <section className="panel overflow-x-auto"><h2 className="h2">Comparação dos motores</h2>
        {!info.data?.results.length ? <p className="text-sm text-muted">Faça o mesmo cenário em cada motor; as medições aparecem aqui.</p> :
          <table className="w-full text-left text-sm">
            <thead><tr className="text-muted">{["Motor", "Conversas", "Latência", "Interrupções", "Ações falhadas", "Duração média"].map((h) => <th key={h} className="py-1 pr-4 font-normal">{h}</th>)}</tr></thead>
            <tbody>{info.data.results.map((r: any) => <tr key={r.engine} className="border-t border-line">
              {[info.data.engines.find((e: any) => e.id === r.engine)?.label ?? r.engine, r.calls, r.latency_ms ? `${r.latency_ms} ms` : "—", r.interruptions, r.failures, `${r.seconds} s`]
                .map((v, i) => <td key={i} className="py-2 pr-4">{v}</td>)}</tr>)}</tbody>
          </table>}
        <p className="mt-2 text-xs text-muted">Latência: tempo entre o fim da sua fala e o primeiro som da resposta, medido da mesma forma nos três. O ruído de fundo pode falsear o valor. A naturalidade e o sotaque só se avaliam a ouvir.</p>
      </section>
    </Page>
  );
}
