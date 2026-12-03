import type { Metadata } from "next";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import { exigirProfissional } from "@/lib/sessao-login";

import { criarPaciente } from "../acoes";
import { FormularioPaciente } from "../formulario-paciente";

export const metadata: Metadata = { title: "Novo paciente" };

export default async function PaginaNovoPaciente() {
  await exigirProfissional();

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita
        voltar="/app/pacientes"
        titulo="Novo paciente"
        subtitulo="Depois do cadastro, o próximo passo é a avaliação inicial"
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        <FormularioPaciente
          acao={criarPaciente}
          pedirConsentimento
          rotuloBotao="Cadastrar"
          urlCancelar="/app/pacientes"
        />
      </div>
    </main>
  );
}
