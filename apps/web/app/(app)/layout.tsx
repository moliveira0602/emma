"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, useData } from "@/lib/api";

const NAV = [["/", "Visão geral"], ["/pipeline", "Pipeline"], ["/chamadas", "Chamadas"], ["/contactos", "Contactos"], ["/agenda", "Agenda"],
  ["/secretaria", "A minha secretária"], ["/conhecimento", "Conhecimento"], ["/simulador", "Simulador"], ["/definicoes", "Definições"]];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data, error } = useData("/auth/me");
  if (!data) return <p role="status" className="p-8 text-sm text-muted">{error ? `Não foi possível carregar: ${error}. Confirme que o pnpm dev está a correr.` : "A carregar…"}</p>;
  return (
    <div className="min-h-screen md:flex">
      <aside className="shrink-0 border-line md:sticky md:top-0 md:flex md:h-screen md:w-56 md:flex-col md:border-r md:p-5 max-md:border-b max-md:p-3">
        <div className="font-serif text-2xl">Emma</div>
        <p className="mb-4 truncate text-xs text-muted max-md:mb-2">{data.organization.name}</p>
        <nav className="flex gap-1 md:flex-col max-md:overflow-x-auto">
          {NAV.map(([href, label]) => {
            const on = href === "/" ? path === "/" : path.startsWith(href);
            return <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${on ? "bg-active font-medium" : "text-muted hover:text-ink"}`}>{label}</Link>;
          })}
        </nav>
        <button className="mt-auto pt-4 text-left text-xs text-muted underline max-md:hidden"
          onClick={async () => { await api("/auth/logout", "POST"); location.href = "/entrar"; }}>Terminar sessão ({data.name})</button>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
