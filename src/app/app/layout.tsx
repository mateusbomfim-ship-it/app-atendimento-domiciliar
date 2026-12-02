import Link from "next/link";

import { Logo } from "@/componentes/logo";
import { NavegacaoApp } from "@/componentes/navegacao-app";
import { SeletorTema } from "@/componentes/seletor-tema";
import { exigirProfissional } from "@/lib/sessao-login";

/**
 * FRONTEIRA DE AUTORIZACAO da area logada.
 *
 * `exigirProfissional()` confere o token contra o banco e redireciona para
 * /entrar se a sessao nao valer. Como layout, roda antes de qualquer page
 * aninhada sob /app.
 *
 * Isto nao dispensa a verificacao dentro de cada acesso a dado clinico: layout
 * garante que ha ALGUEM logado, nao que esse alguem seja dono do registro
 * pedido. Esse filtro e o `profissionalId` no WHERE, em src/dados/.
 */
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const profissional = await exigirProfissional();

  return (
    <div className="flex min-h-full flex-col">
      {/* Celular: o menu desce para uma segunda linha; nao cabe ao lado do tema e do Sair. */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-borda bg-painel px-4 py-2 sm:flex-nowrap sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/app" aria-label="TeraLar, início" className="flex min-h-11 items-center">
            <Logo className="h-6" />
          </Link>
          <div className="hidden sm:block">
            <NavegacaoApp />
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <SeletorTema />
          <span className="hidden truncate text-sm font-medium sm:block">{profissional.nome}</span>
          <Link href="/sair" className="flex min-h-11 min-w-11 items-center justify-center px-1 text-sm text-secundario underline-offset-4 hover:text-foreground hover:underline">
            Sair
          </Link>
        </div>
        <div className="-mx-1 w-full sm:hidden">
          <NavegacaoApp />
        </div>
      </header>
      {children}
    </div>
  );
}
