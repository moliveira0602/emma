"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, useData } from "@/lib/api";
import { Logo, LogoSymbol, ThemeToggle } from "@/components/ui";

// [rota, nome, traçado do ícone em 24×24]
const NAV = [
  ["/", "Visão geral", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"],
  ["/pipeline", "Pipeline", "M4 4h4v16H4zM10 4h4v11h-4zM16 4h4v7h-4z"],
  ["/chamadas", "Chamadas", "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"],
  ["/contactos", "Contactos", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 6 0 0 1 16 0"],
  ["/agenda", "Agenda", "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"],
  ["/secretaria", "A minha secretária", "M4 14v-2a8 8 0 0 1 16 0v2M4 13h3v6H4zM17 13h3v6h-3z"],
  ["/conhecimento", "Conhecimento", "M12 6c-2-2-5-2-8-1v14c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v14"],
  ["/simulador", "Simulador", "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"],
  ["/definicoes", "Definições", "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"],
];

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data, error } = useData("/auth/me");
  // Só se aplica em ecrãs largos; no telemóvel o menu continua no topo.
  // Lido logo à primeira para a barra não animar ao abrir a página (o menu só é desenhado no navegador).
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && localStorage.getItem("emma-sidebar") === "collapsed");
  const toggle = () => { localStorage.setItem("emma-sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); };
  const fade = `transition-opacity duration-200 ${collapsed ? "md:opacity-0" : ""}`;
  if (!data) return <p role="status" className="p-8 text-sm text-muted">{error ? `Não foi possível carregar: ${error}. Confirme que o pnpm dev está a correr.` : "A carregar…"}</p>;
  return (
    <div className="relative min-h-screen md:flex">
      {/* Canto superior direito: da página em ecrãs largos, do cabeçalho no telemóvel. */}
      <ThemeToggle className="absolute right-3 top-3 z-10 border border-line hover:border-deep md:right-8" />
      {/* Mesma margem aberta e recolhida: só a largura muda, os ícones não saem do sítio. */}
      <aside className={`shrink-0 border-line transition-[width] duration-300 ease-out-soft motion-reduce:transition-none md:sticky md:top-0 md:flex md:h-screen md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-r md:p-3 max-md:border-b max-md:p-3 ${collapsed ? "md:w-16" : "md:w-56"}`}>
        <div className="relative mb-3 h-7 shrink-0">
          <div className={`absolute left-2 top-1 max-md:left-0 ${fade}`}><Logo className="w-32 max-w-none" /></div>
          <div aria-hidden className={`absolute left-0 top-1 transition-opacity duration-200 max-md:hidden ${collapsed ? "" : "opacity-0"}`}><LogoSymbol /></div>
        </div>
        <p className={`mb-4 truncate whitespace-nowrap px-2.5 text-xs text-muted max-md:mb-2 max-md:px-0 ${fade}`}>{data.organization.name}</p>
        <nav id="menu" className="flex gap-1 md:flex-col max-md:overflow-x-auto">
          {NAV.map(([href, label, icon]) => {
            const on = href === "/" ? path === "/" : path.startsWith(href);
            return <Link key={href} href={href} aria-current={on ? "page" : undefined} title={collapsed ? label : undefined}
              className={`flex shrink-0 items-center gap-2.5 overflow-hidden whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm transition-colors duration-150 max-md:px-3 ${on ? "bg-active font-medium" : "text-muted hover:bg-line/50 hover:text-ink"}`}>
              <span className="max-md:hidden"><Icon d={icon} /></span><span className={fade}>{label}</span></Link>;
          })}
        </nav>
        <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="menu" title={collapsed ? "Expandir menu" : undefined}
          className="mt-auto flex shrink-0 items-center gap-2.5 overflow-hidden whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors duration-150 hover:bg-line/50 hover:text-ink max-md:hidden">
          <span className={`transition-transform duration-300 ease-out-soft motion-reduce:transition-none ${collapsed ? "rotate-180" : ""}`}><Icon d="M15 6l-6 6 6 6" /></span>
          <span className={fade}>{collapsed ? "Expandir menu" : "Recolher menu"}</span>
        </button>
        <button className={`whitespace-nowrap px-2.5 pt-3 text-left text-xs text-muted underline transition-[opacity,visibility] duration-200 max-md:hidden ${collapsed ? "invisible opacity-0" : ""}`}
          onClick={async () => { await api("/auth/logout", "POST"); location.href = "/entrar"; }}>Terminar sessão ({data.name})</button>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8 md:pt-16">{children}</main>
    </div>
  );
}
