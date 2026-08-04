import type { Metadata } from "next";
import Link from "next/link";

import { exigirProfissional } from "@/lib/sessao-login";

export const metadata: Metadata = { title: "Inicio" };

export default async function PaginaApp() {
  const profissional = await exigirProfissional();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4">
      <h1 className="text-xl font-semibold tracking-tight">Ola, {profissional.nome}</h1>
      <Link
        href="/app/pacientes"
        className="rounded-md bg-zinc-900 px-4 py-2.5 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        Pacientes
      </Link>
    </main>
  );
}
