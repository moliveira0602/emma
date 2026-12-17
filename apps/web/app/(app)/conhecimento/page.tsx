"use client";
import { useState } from "react";
import { api, useData, when } from "@/lib/api";
import { Empty, Field, Form, Load, Page } from "@/components/ui";

const STATUS: Record<string, string> = { pending: "Por aprovar", approved: "Aprovado", rejected: "Rejeitado" };

export default function Knowledge() {
  const { data, error, reload } = useData("/knowledge");
  const [results, setResults] = useState<any[] | null>(null);
  return (
    <Page title="Conhecimento" intro="A secretária só usa conteúdo aprovado. Editar um documento volta a exigir aprovação.">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="panel lg:col-span-2"><h2 className="h2">Escrever</h2>
          <Form reset submit="Adicionar" onSubmit={async (f) => { await api("/knowledge", "POST", Object.fromEntries(f)); await reload(); }}>
            <Field label="Título ou pergunta"><input name="title" required className="field" /></Field>
            <Field label="Conteúdo ou resposta"><textarea name="content" required minLength={10} rows={4} className="field" /></Field>
          </Form>
        </div>
        <div className="panel space-y-5"><h2 className="h2">Importar</h2>
          <Form reset submit="Importar página" onSubmit={async (f) => { await api("/knowledge/website", "POST", { url: f.get("url") }); await reload(); }}>
            <Field label="Página do website"><input name="url" type="url" required placeholder="https://" className="field" /></Field>
          </Form>
          <Form reset submit="Carregar ficheiro" onSubmit={async (f) => { await api("/knowledge/file", "POST", f); await reload(); }}>
            <Field label="PDF, TXT ou MD (até 8 MB)"><input name="file" type="file" accept=".pdf,.txt,.md" required className="text-sm" /></Field>
          </Form>
        </div>
      </div>
      <div className="panel"><h2 className="h2">O que a secretária encontraria</h2>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q") as string; setResults(await api(`/knowledge/search?q=${encodeURIComponent(q)}`)); }}>
          <input name="q" required minLength={2} className="field" placeholder="Faça uma pergunta como um cliente" aria-label="Pergunta" /><button className="btn">Procurar</button>
        </form>
        {results && (!results.length ? <p className="mt-3 text-sm text-warn">Sem informação aprovada: a secretária registaria o pedido para um humano.</p> :
          results.map((r, i) => <p key={i} className="mt-3 whitespace-pre-line border-t border-line pt-2 text-sm">{r.content.slice(0, 400)}</p>))}
      </div>
      <Load data={data} error={error} />
      {data && (!data.length ? <Empty>Sem documentos.</Empty> : data.map((d: any) => <article key={d.id} className="panel text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-medium">{d.title}</h3><p className="text-xs text-muted">{d.type} · origem: {d.origin} · v{d.version} · {when(d.updated_at)}</p></div>
          <span className={`tag ${d.status === "approved" ? "bg-active" : ""}`}>{STATUS[d.status]}</span>
        </div>
        <details className="mt-2"><summary className="cursor-pointer text-muted">Rever e editar</summary>
          <Form submit="Guardar alterações" className="mt-2 space-y-2" onSubmit={async (f) => { await api(`/knowledge/${d.id}`, "PATCH", { content: f.get("content") }); await reload(); }}>
            <textarea name="content" defaultValue={d.content} rows={8} className="field" aria-label="Conteúdo" />
          </Form>
        </details>
        <div className="mt-3 flex gap-2">
          {d.status !== "approved" && <button className="btn" onClick={async () => { await api(`/knowledge/${d.id}`, "PATCH", { status: "approved" }); reload(); }}>Aprovar</button>}
          {d.status === "approved" && <button className="btn-quiet" onClick={async () => { await api(`/knowledge/${d.id}`, "PATCH", { status: "pending" }); reload(); }}>Retirar aprovação</button>}
          <button className="btn-quiet" onClick={async () => { if (confirm("Eliminar este documento?")) { await api(`/knowledge/${d.id}`, "DELETE"); reload(); } }}>Eliminar</button>
        </div>
      </article>))}
    </Page>
  );
}
