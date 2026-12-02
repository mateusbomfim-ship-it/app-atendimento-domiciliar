"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/app", rotulo: "Painel", ativo: (caminho: string) => caminho === "/app" },
  { href: "/app/pacientes", rotulo: "Pacientes", ativo: (caminho: string) => caminho.startsWith("/app/pacientes") },
] as const;

/** Menu da area logada. Cliente so para saber a pagina aberta e marcar o item. */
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
