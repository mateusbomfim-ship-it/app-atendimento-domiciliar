import type { Metadata } from "next";

import { exigirProfissional } from "@/lib/sessao-login";

import { criarPaciente } from "../acoes";
import { FormularioPaciente } from "../formulario-paciente";

export const metadata: Metadata = { title: "Novo paciente" };

export default async function PaginaNovoPaciente() {
  await exigirProfissional();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4 md:max-w-2xl md:p-6">
      <h1 className="text-xl font-semibold tracking-tight">Novo paciente</h1>
      <FormularioPaciente
        acao={criarPaciente}
        pedirConsentimento
        rotuloBotao="Cadastrar"
        urlCancelar="/app/pacientes"
      />
    </main>
  );
}
