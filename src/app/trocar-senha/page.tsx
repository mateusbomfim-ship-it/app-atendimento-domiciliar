import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { lerSessaoAtual } from "@/lib/sessao-login";

import { trocarSenha } from "./acoes";
import { FormularioNovaSenha } from "./formulario";

export const metadata: Metadata = { title: "Trocar senha" };

export default async function PaginaTrocarSenha() {
  const profissional = await lerSessaoAtual();
  if (!profissional) redirect("/entrar");
  if (!profissional.trocarSenha) redirect("/app");

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Crie uma senha nova</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Você entrou com uma senha temporária. Antes de continuar, defina uma senha que só você
          conheça.
        </p>
      </div>
      <FormularioNovaSenha acao={trocarSenha} />
      <Link href="/sair" className="inline-flex min-h-11 items-center text-sm underline">
        Sair sem trocar
      </Link>
    </main>
  );
}
