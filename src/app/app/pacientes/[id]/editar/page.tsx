import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosPaciente from "@/dados/paciente";
import { formatarData, paraCampoData } from "@/lib/formato";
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

  const prontuario = `/app/pacientes/${paciente.id}`;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <header className="flex flex-col gap-1">
        <Link
          href={prontuario}
          className="inline-flex min-h-11 items-center self-start text-sm text-secundario underline"
        >
          Voltar
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Editar paciente</h1>
        <p className="text-sm text-secundario">{paciente.nome}</p>
      </header>

      <FormularioPaciente
        acao={atualizarPaciente.bind(null, paciente.id)}
        valoresIniciais={{
          nome: paciente.nome ?? "",
          dataNascimento: paraCampoData(paciente.dataNascimento),
          endereco: paciente.endereco ?? "",
          autorizaImagem: paciente.consentimentoImagemEm ? "on" : "",
        }}
        // Consentimento de dados nao e repergunta: a data e a do cadastro e nao
        // pode ser reescrita por um salvamento posterior.
        pedirConsentimento={false}
        imagemAutorizadaEm={
          paciente.consentimentoImagemEm ? formatarData(paciente.consentimentoImagemEm) : null
        }
        rotuloBotao="Salvar"
        urlCancelar={prontuario}
      />
    </main>
  );
}
