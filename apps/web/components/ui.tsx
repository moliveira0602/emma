"use client";
import { useState, type FormEvent, type ReactNode } from "react";

export function Page({ title, intro, actions, children }: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-serif text-3xl">{title}</h1>{intro && <p className="mt-1 max-w-2xl text-sm text-muted">{intro}</p>}</div>
        {actions}
      </header>
      {children}
    </div>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-lg border border-dashed border-line p-6 text-sm text-muted">{children}</p>;
export const Load = ({ data, error }: { data: unknown; error: string }) =>
  error ? <p role="alert" className="text-sm text-warn">{error}</p> : !data ? <p className="text-sm text-muted">A carregar…</p> : null;

export function EnvSwitch({ value, onChange }: { value: string; onChange: (v: "live" | "test") => void }) {
  return (
    <div role="group" aria-label="Ambiente" className="flex rounded-md border border-line p-0.5 text-sm">
      {(["live", "test"] as const).map((v) => (
        <button key={v} onClick={() => onChange(v)} aria-pressed={value === v}
          className={`rounded px-3 py-1 ${value === v ? "bg-active" : "text-muted"}`}>{v === "live" ? "Produção" : "Simulação"}</button>
      ))}
    </div>
  );
}

/** Formulário com estado de envio e mensagem de erro/sucesso. */
export function Form({ onSubmit, submit, children, className = "space-y-3", reset }: {
  onSubmit: (f: FormData) => Promise<unknown>; submit: string; children: ReactNode; className?: string; reset?: boolean;
}) {
  const [state, setState] = useState({ busy: false, msg: "", ok: true });
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState({ busy: true, msg: "", ok: true });
    try {
      await onSubmit(new FormData(form));
      if (reset) form.reset();
      setState({ busy: false, msg: "Guardado.", ok: true });
    } catch (err) { setState({ busy: false, msg: (err as Error).message, ok: false }); }
  }
  return (
    <form onSubmit={handle} className={className}>
      {children}
      <div className="flex items-center gap-3">
        <button className="btn" disabled={state.busy}>{submit}</button>
        <span role="status" className={`text-sm ${state.ok ? "text-muted" : "text-warn"}`}>{state.msg}</span>
      </div>
    </form>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="label">{label}</span>{children}</label>;
