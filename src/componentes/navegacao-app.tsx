"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  {
    href: "/app",
    rotulo: "Início",
    ativo: (caminho: string) => caminho === "/app",
    icone: <path d="M4 20V10l8-6 8 6v10z" />,
  },
  {
    href: "/app/pacientes",
    rotulo: "Pacientes",
    ativo: (caminho: string) => caminho.startsWith("/app/pacientes"),
    icone: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6" />
      </>
    ),
  },
  {
    href: "/app/gestao",
    rotulo: "Gestão",
    ativo: (caminho: string) => caminho.startsWith("/app/gestao"),
    icone: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  },
] as const;

/** Menu da area logada no topo (tablet e computador). Cliente so para marcar a pagina aberta. */
export function NavegacaoApp() {
  const caminho = usePathname();
  return (
    <nav aria-label="Principal" className="flex gap-1">
      {ITENS.map((item) => {
        const ativo = item.ativo(caminho);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={ativo ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors ${
              ativo ? "bg-marca-suave text-marca" : "text-secundario hover:bg-foreground/4 hover:text-foreground"
            }`}
          >
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

// Telas de tarefa (sessao, avaliacao, formularios) ja tem barra fixa de concluir no rodape:
// a navegacao so aparece nas telas de consulta.
const COM_BARRA = /^\/app(\/pacientes(\/(?!novo$)[^/]+)?|\/gestao)?$/;

/** Navegacao no rodape do celular, no alcance do polegar. */
export function NavegacaoInferior() {
  const caminho = usePathname();
  if (!COM_BARRA.test(caminho)) return null;
  return (
    <>
      {/* Reserva o espaco da barra fixa para o fim da pagina nao ficar por baixo dela. */}
      <div aria-hidden="true" className="h-20 sm:hidden" />
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-borda bg-painel px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {ITENS.map((item) => {
          const ativo = item.ativo(caminho);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs ${
                ativo ? "font-semibold text-marca" : "text-apagado"
              }`}
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                {item.icone}
              </svg>
              {item.rotulo}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
