import type { Metadata } from "next";

import { FormularioEsqueciSenha } from "./formulario";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default function PaginaEsqueciSenha() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Esqueci a senha</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Informe o e-mail da sua conta. Vamos enviar um link para voce criar uma senha nova.
        </p>
      </div>
      <FormularioEsqueciSenha />
    </main>
  );
}
