import type { Metadata } from "next";
import Link from "next/link";

import { exigirProfissional } from "@/lib/sessao-login";

export const metadata: Metadata = { title: "Inicio" };

export default async function PaginaApp() {
  const profissional = await exigirProfissional();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold tracking-tight">Ola, {profissional.nome}</h1>

      {/* Primeiro toque do fluxo de 90 segundos. Fica no topo e e o maior alvo. */}
      <Link
        href="/app/sessao/nova"
        className="flex min-h-16 items-center justify-center rounded-md bg-zinc-900 px-4 text-lg font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        Nova sessao
      </Link>

      <Link
        href="/app/pacientes"
        className="flex min-h-14 items-center justify-center rounded-md border border-zinc-300 px-4 text-base font-medium dark:border-zinc-700"
      >
        Pacientes
      </Link>
    </main>
  );
}
