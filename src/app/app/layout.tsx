import Link from "next/link";

import { Logo } from "@/componentes/logo";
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
      <header className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <Link href="/app" aria-label="TeraLar, início">
          <Logo className="h-6" />
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-sm font-medium">{profissional.nome}</span>
          <Link href="/sair" className="text-sm underline">
            Sair
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}
