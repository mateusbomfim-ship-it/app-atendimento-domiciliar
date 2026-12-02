import type { Metadata } from "next";
import { notFound } from "next/navigation";

import * as dadosPaciente from "@/dados/paciente";
import { paraCampoData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { atualizarPaciente } from "../../acoes";
import { FormularioPaciente } from "../../formulario-paciente";

export const metadata: Metadata = { title: "Editar paciente" };

export default async function PaginaEditarPaciente({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  // Anonimizado nao tem o que editar: identificacao nova o reidentificaria.
  if (!paciente || paciente.situacao === "anonimizado") notFound();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4 md:max-w-2xl md:p-6">
      <h1 className="text-xl font-semibold tracking-tight">Editar paciente</h1>
      <FormularioPaciente
        acao={atualizarPaciente.bind(null, paciente.id)}
        valoresIniciais={{
          nome: paciente.nome ?? "",
          dataNascimento: paraCampoData(paciente.dataNascimento),
          endereco: paciente.endereco ?? "",
        }}
        // Consentimento nao e repergunta: a data e a do cadastro e nao pode ser
        // reescrita por um salvamento posterior.
        pedirConsentimento={false}
        rotuloBotao="Salvar"
        urlCancelar={`/app/pacientes/${paciente.id}`}
      />
    </main>
  );
}
