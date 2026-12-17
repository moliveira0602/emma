"use client";
import { api, useData } from "@/lib/api";
import { Empty, Load, Page } from "@/components/ui";

export default function Contacts() {
  const { data, error, reload } = useData("/contacts", ["pipeline"]);
  return (
    <Page title="Contactos" intro="Criados a partir das chamadas. A exportação e a eliminação respondem a pedidos de titulares (RGPD).">
      <Load data={data} error={error} />
      {data && (!data.length ? <Empty>Ainda sem contactos.</Empty> : <ul className="panel divide-y divide-line !py-1">
        {data.map((c: any) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div><p className="font-medium">{c.name || "Nome por confirmar"} {c.is_client && <span className="tag">Cliente</span>} {c.name && !c.name_confirmed && <span className="tag border-transparent bg-warn-bg !text-warn">nome por confirmar</span>}</p>
            <p className="text-muted">{c.phone_e164 || "sem número"} · {c.calls} chamada(s){c.themes ? ` · ${c.themes}` : ""}</p></div>
          <div className="flex gap-2">
            {c.name && !c.name_confirmed && <button className="btn-quiet" onClick={async () => { await api(`/contacts/${c.id}`, "PATCH", { nameConfirmed: true }); reload(); }}>Nome está certo</button>}
            <button className="btn-quiet" onClick={async () => { await api(`/contacts/${c.id}`, "PATCH", { isClient: !c.is_client }); reload(); }}>{c.is_client ? "Não é cliente" : "Marcar como cliente"}</button>
            <a className="btn-quiet" href={`/api/contacts/${c.id}/export`}>Exportar</a>
            <button className="btn-quiet text-warn" onClick={async () => {
              if (!confirm("Eliminar definitivamente o contacto, as chamadas e os cartões?")) return;
              await api(`/contacts/${c.id}`, "DELETE"); reload();
            }}>Eliminar</button>
          </div>
        </li>)}
      </ul>)}
    </Page>
  );
}
