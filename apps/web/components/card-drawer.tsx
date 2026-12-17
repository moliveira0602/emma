"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useData, when } from "@/lib/api";
import { ConfirmName, Load } from "@/components/ui";

const List = ({ title, items }: { title: string; items?: string[] }) =>
  items?.length ? <div><h3 className="label">{title}</h3><ul className="list-disc space-y-1 pl-4 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null;

export function CardDrawer({ id, stages, onClose }: { id: string; stages: { key: string; label: string }[]; onClose: () => void }) {
  const { data, error, reload } = useData(`/leads/${id}`, ["pipeline"]);
  const team = useData("/team");
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => { setClosing(true); setTimeout(onClose, 160); }, [onClose]); // 160 ms = saída em globals.css
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [close]);
  const patch = async (body: object) => { await api(`/leads/${id}`, "PATCH", body); await reload(); };
  const l = data?.lead, d = l?.details ?? {};
  return (
    <div className={`overlay fixed inset-0 z-20 flex justify-end bg-black/30 ${closing ? "closing" : ""}`} onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Detalhe do cartão" className="drawer h-full w-full max-w-lg space-y-5 overflow-y-auto border-l border-line bg-surface p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between gap-4"><h2 className="font-bold text-2xl">{l?.title ?? "Cartão"}</h2><button className="btn-quiet h-fit" onClick={close}>Fechar</button></div>
        <Load data={data} error={error} />
        {l && <>
          <p className="text-sm">{l.contact_name || "Nome por confirmar"} · {l.phone_e164 || "sem número"}{l.email ? ` · ${l.email}` : ""}
            {l.environment === "test" && <span className="tag ml-2">Simulação</span>}</p>
          {l.contact_name && !l.name_confirmed && <ConfirmName key={l.contact_name} contactId={l.contact_id} name={l.contact_name} onDone={reload} />}
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">Etapa</span><select className="field" value={l.stage} onChange={(e) => patch({ stage: e.target.value })}>
              {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
            <label><span className="label">Prioridade</span><select className="field" value={l.priority} onChange={(e) => patch({ priority: e.target.value })}>
              {["baixa", "normal", "alta", "urgente"].map((p) => <option key={p}>{p}</option>)}</select></label>
            <label><span className="label">Tema</span><select className="field" value={l.theme} onChange={(e) => patch({ theme: e.target.value })}>
              {[...new Set([l.theme, "Geral", ...(team.data?.services ?? []).filter((s: any) => s.active).map((s: any) => s.name)])].map((n: any) => <option key={n}>{n}</option>)}</select></label>
            <label><span className="label">Responsável</span><select className="field" value={l.professional_id ?? ""} onChange={(e) => patch({ professionalId: e.target.value || null })}>
              <option value="">Por atribuir</option>{(team.data?.professionals ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          </div>
          {l.locked_by_human && <p className="text-xs text-muted">A etapa foi definida manualmente. <button className="underline" onClick={() => patch({ automatic: true })}>Voltar ao automático</button></p>}
          <label className="block"><span className="label">Pedido (pode corrigir)</span>
            <textarea key={l.description} className="field" rows={3} defaultValue={l.description}
              onBlur={(e) => e.target.value !== l.description && patch({ description: e.target.value })} /></label>
          {d.summary && <div><h3 className="label">Resumo da última chamada</h3><p className="text-sm">{d.summary}</p></div>}
          <List title="Declarado pelo interlocutor" items={d.statedFacts} />
          <List title="Inferido automaticamente (por confirmar)" items={d.inferences} />
          <List title="Informação em falta" items={d.missingInfo} />
          <List title="Próximas ações" items={d.nextActions} />
          <List title="Verificar conflito de interesses" items={d.conflictCheckNames} />
          {data.tasks.length > 0 && <div><h3 className="label">Tarefas</h3>{data.tasks.map((t: any) => <p key={t.id} className="flex justify-between gap-2 py-1 text-sm">
            <span className={t.done_at ? "text-muted line-through" : ""}>{t.title}</span>
            {!t.done_at && <button className="btn-quiet" onClick={async () => { await api(`/tasks/${t.id}/done`, "POST"); reload(); }}>Feito</button>}</p>)}</div>}
          {data.appointments.length > 0 && <div><h3 className="label">Marcações</h3>{data.appointments.map((a: any) =>
            <p key={a.id} className="text-sm">{when(a.starts_at)} · {a.professional} · {a.mode}{a.status !== "confirmed" && ` (${a.status === "done" ? "realizada" : "cancelada"})`}</p>)}</div>}
          <div><h3 className="label">Chamadas ({data.calls.length})</h3>{data.calls.map((c: any) =>
            <Link key={c.id} href={`/chamadas/${c.id}`} className="block border-t border-line py-2 text-sm hover:underline">{when(c.started_at)} · {c.outcome || "a processar"}</Link>)}</div>
        </>}
      </div>
    </div>
  );
}
