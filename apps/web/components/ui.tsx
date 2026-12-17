"use client";
import { api } from "@/lib/api";
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";

/** Versão verde no tema claro, marfim no escuro (docs/brand/01_Logotipos), sem alterações. */
const Mark = ({ name, alt, className }: { name: string; alt: string; className: string }) => (
  <>
    <img src={`/brand/emma-${name}-verde.svg`} alt={alt} className={`only-light h-auto ${className}`} />
    <img src={`/brand/emma-${name}-marfim.svg`} alt={alt} className={`only-dark h-auto ${className}`} />
  </>
);
/** Assinatura horizontal oficial. Mínimo: 120 px de largura. */
export const Logo = ({ className = "w-32" }: { className?: string }) => <Mark name="horizontal" alt="Emma" className={className} />;
/** Símbolo oficial isolado, para espaços compactos. */
export const LogoSymbol = () => <Mark name="simbolo" alt="Emma" className="w-10" />;

/** Alterna entre a versão clara e a escura e guarda a escolha neste navegador. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    localStorage.setItem("emma-theme", root.dataset.theme);
  }
  const icon = (d: string, only: string) => (
    <svg viewBox="0 0 24 24" className={`size-5 shrink-0 ${only}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  );
  return (
    <button type="button" onClick={toggle} title="Alternar entre versão clara e escura" className={`flex size-9 items-center justify-center rounded-md text-sm text-muted transition-colors duration-150 hover:text-ink ${className}`}>
      {icon("M20 14.5A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z", "only-light")}
      {icon("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19", "only-dark")}
      <span className="sr-only"><span className="only-light">Versão escura</span><span className="only-dark">Versão clara</span></span>
    </button>
  );
}

export const Wave = ({ label }: { label?: string }) => (
  <span className="wave" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    {[18, 44, 70, 42, 18, 50, 94, 68, 24].map((h, i) => <span key={i} style={{ "--h": `${h}%`, animationDelay: `${i * 95}ms` } as CSSProperties} />)}
  </span>
);

export function Page({ title, intro, actions, children }: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-bold text-3xl">{title}</h1>{intro && <p className="mt-1 max-w-2xl text-sm text-muted">{intro}</p>}</div>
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
          className={`rounded px-3 py-1 transition-colors duration-200 ${value === v ? "bg-active" : "text-muted"}`}>{v === "live" ? "Produção" : "Simulação"}</button>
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
/** Nome ouvido numa chamada e ainda não validado por ninguém: corrige-se aqui ou confirma-se como está. */
export function ConfirmName({ contactId, name, onDone }: { contactId: string; name: string; onDone: () => unknown }) {
  return (
    <div className="rounded-md bg-warn-bg p-3 text-sm text-warn">
      <Form submit="Confirmar nome" className="space-y-2" onSubmit={async (f) => { await api(`/contacts/${contactId}`, "PATCH", { name: String(f.get("name")).trim() }); await onDone(); }}>
        <label className="block">Nome por confirmar: foi ouvido ao telefone.
          <input name="name" defaultValue={name} required className="field mt-1 text-ink" /></label>
      </Form>
    </div>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="label">{label}</span>{children}</label>;
