import type { Metadata } from "next";
import Link from "next/link";

import { exigirProfissional } from "@/lib/sessao-login";

import { criarPaciente } from "../acoes";
import { FormularioPaciente } from "../formulario-paciente";

export const metadata: Metadata = { title: "Novo paciente" };

export default async function PaginaNovoPaciente() {
  await exigirProfissional();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <header className="flex flex-col gap-1">
        <Link
          href="/app/pacientes"
          className="inline-flex min-h-11 items-center self-start text-sm text-secundario underline"
        >
          Voltar
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Novo paciente</h1>
        <p className="text-sm text-secundario">Depois do cadastro, o próximo passo é a avaliação inicial</p>
      </header>
      <FormularioPaciente
        acao={criarPaciente}
        pedirConsentimento
        rotuloBotao="Cadastrar"
        urlCancelar="/app/pacientes"
      />
    </main>
  );
}
