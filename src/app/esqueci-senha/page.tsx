import type { Metadata } from "next";

import { LayoutAcesso } from "@/componentes/layout-acesso";

import { FormularioEsqueciSenha } from "./formulario";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default function PaginaEsqueciSenha() {
  return (
    <LayoutAcesso>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Esqueci a senha</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Informe o e-mail da sua conta. Vamos enviar um link para você criar uma senha nova.
        </p>
      </div>
      <FormularioEsqueciSenha />
    </LayoutAcesso>
  );
}
