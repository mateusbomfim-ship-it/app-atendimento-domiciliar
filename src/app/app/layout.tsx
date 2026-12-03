import Link from "next/link";

import { Logo } from "@/componentes/logo";
import { MenuConta } from "@/componentes/menu-conta";
import { NavegacaoApp, NavegacaoInferior } from "@/componentes/navegacao-app";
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
      {/* Celular: so logo e conta no topo; a navegacao fica no rodape (NavegacaoInferior). */}
      <header className="flex items-center justify-between gap-4 border-b border-borda bg-painel px-4 py-2 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/app" aria-label="TeraLar, início" className="flex min-h-11 items-center">
            <Logo className="h-6" />
          </Link>
          <div className="hidden sm:block">
            <NavegacaoApp />
          </div>
        </div>
        <MenuConta nome={profissional.nome} />
      </header>
      {children}
      <NavegacaoInferior />
    </div>
  );
}
