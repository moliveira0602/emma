"use client";
import { api, useData, when } from "@/lib/api";
import { Empty, Field, Form, Load, Page } from "@/components/ui";

export default function Agenda() {
  const { data, error, reload } = useData("/agenda", ["agenda"]);
  const team = useData("/team");
  const days = new Map<string, any[]>();
  for (const a of data ?? []) {
    const d = new Date(a.starts_at).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" });
    days.set(d, [...(days.get(d) ?? []), a]);
  }
  return (
    <Page title="Agenda" intro="Agenda interna. A sincronização com Google, Outlook e CalDAV ainda não está disponível.">
      <Load data={data} error={error} />
      {data && !data.length && <Empty>Sem consultas marcadas.</Empty>}
      {[...days].map(([day, list]) => <section key={day} className="panel"><h2 className="h2 capitalize">{day}</h2>
        {list.map((a) => <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 text-sm">
          <span>{when(a.starts_at)} · {a.contact} · {a.professional} · {a.mode} {a.environment === "test" && <span className="tag">Simulação</span>} {a.status !== "confirmed" && <span className="tag">{a.status === "done" ? "Realizada" : "Cancelada"}</span>}</span>
          {a.status === "confirmed" && <span className="flex gap-2">
            {([["done", "Realizada"], ["cancelled", "Cancelar"]] as const).map(([status, label]) =>
              <button key={status} className="btn-quiet" onClick={async () => { await api(`/appointments/${a.id}`, "PATCH", { status }); reload(); }}>{label}</button>)}
          </span>}
        </div>)}
      </section>)}
      <section className="panel"><h2 className="h2">Férias e feriados</h2>
        {(team.data?.blocks ?? []).map((b: any) => <p key={b.id} className="flex justify-between py-1 text-sm">
          <span>{when(b.starts_at)} → {when(b.ends_at)} {b.reason}</span>
          <button className="btn-quiet" onClick={async () => { await api(`/blocks/${b.id}`, "DELETE"); team.reload(); }}>Remover</button></p>)}
        <Form reset submit="Bloquear período" className="mt-3 space-y-3" onSubmit={async (f) => { await api("/blocks", "POST", Object.fromEntries(f)); await team.reload(); }}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="De"><input type="date" name="from" required className="field" /></Field>
            <Field label="Até"><input type="date" name="to" required className="field" /></Field>
            <Field label="Motivo"><input name="reason" className="field" /></Field>
          </div>
        </Form>
      </section>
    </Page>
  );
}
