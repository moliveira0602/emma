"use client";
import { useState } from "react";
import { api, useData, when } from "@/lib/api";
import { EnvSwitch, Load, Page } from "@/components/ui";
import { CardDrawer } from "@/components/card-drawer";

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export default function Pipeline() {
  const [env, setEnv] = useState<"live" | "test">("live");
  const [theme, setTheme] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState("");
  const { data, error, reload } = useData(`/pipeline?environment=${env}`, ["pipeline", "agenda"]);
  const cards = (data?.cards ?? []).filter((c: any) => (!theme || c.theme === theme) && `${c.title} ${c.description} ${c.phone_e164}`.toLowerCase().includes(search.toLowerCase()));
  const themes = [...new Set((data?.cards ?? []).map((c: any) => c.theme))].sort() as string[];

  async function move(id: string, stage: string) {
    setOver("");
    if (!id || data.cards.find((c: any) => c.id === id)?.stage === stage) return;
    await api(`/leads/${id}`, "PATCH", { stage });
    reload();
  }
  return (
    <Page title="Pipeline" intro="Os cartões são criados e atualizados pelas chamadas, um por contacto e tema. Arraste para mudar de etapa." actions={<EnvSwitch value={env} onChange={setEnv} />}>
      <div className="flex flex-wrap gap-2">
        <input className="field max-w-xs" placeholder="Procurar" aria-label="Procurar" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="field max-w-xs" aria-label="Tema" value={theme} onChange={(e) => setTheme(e.target.value)}>
          <option value="">Todos os temas</option>{themes.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <Load data={data} error={error} />
      {data && <div className="flex gap-3 overflow-x-auto pb-4">
        {data.stages.map((s: any) => {
          const list = cards.filter((c: any) => c.stage === s.key);
          return (
            <section key={s.key} aria-label={s.label} className={`w-64 shrink-0 rounded-lg p-2 transition-colors duration-200 ${over === s.key ? "bg-active" : "bg-line/40"}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s.key); }} onDrop={(e) => move(e.dataTransfer.getData("text/plain"), s.key)}>
              <h2 className="flex justify-between px-1 pb-2 text-sm font-medium">{s.label}<span className="text-muted">{list.length}</span></h2>
              <div className="min-h-24 space-y-2">
                {list.map((c: any) => (
                  <button key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)} onClick={() => setOpen(c.id)}
                    className="block w-full cursor-grab rounded-md border border-line bg-surface p-3 text-left transition hover:border-deep"
                    style={{ borderLeft: `3px solid hsl(${hue(c.theme)} 35% 45%)` }}>
                    <span className="block text-xs text-muted">{c.theme}</span>
                    <span className="block text-sm font-medium">{c.name || c.phone_e164 || "Contacto sem nome"}</span>
                    {c.description && <span className="mt-1 line-clamp-2 block text-xs text-muted">{c.description}</span>}
                    <span className="mt-2 flex flex-wrap gap-1">
                      {c.name && !c.name_confirmed && <span className="tag border-transparent bg-warn-bg !text-warn">nome por confirmar</span>}
                      {c.priority !== "normal" && <span className={`tag ${c.priority !== "baixa" ? "border-transparent bg-warn-bg !text-warn" : ""}`}>{c.priority}</span>}
                      {c.next_appointment && <span className="tag">{when(c.next_appointment)}</span>}
                      {c.open_tasks > 0 && <span className="tag">{c.open_tasks} tarefa(s)</span>}
                      <span className="tag">{c.calls} chamada(s)</span>
                    </span>
                    {c.professional && <span className="mt-2 block text-xs text-muted">{c.professional}</span>}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>}
      {open && <CardDrawer id={open} stages={data?.stages ?? []} onClose={() => setOpen(null)} />}
    </Page>
  );
}
