import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { LayoutAcesso } from "@/componentes/layout-acesso";
import { COOKIE_CADASTRO, lerCadastroPendente } from "@/lib/google";

import { FormularioCadastro } from "../formulario";

export const metadata: Metadata = { title: "Concluir cadastro" };

/** Chega aqui so quem voltou do Google sem conta no TeraLar. */
export default async function PaginaCadastroGoogle() {
  const armazem = await cookies();
  const identidade = lerCadastroPendente(armazem.get(COOKIE_CADASTRO)?.value);
  if (!identidade) redirect("/entrar?google=expirou");

  return (
    <LayoutAcesso>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Concluir cadastro</h1>
        <p className="text-sm text-secundario">Faltam só seus dados profissionais</p>
      </div>
      <FormularioCadastro google={{ nome: identidade.nome, email: identidade.email }} />
    </LayoutAcesso>
  );
}
