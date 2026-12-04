import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as dadosPaciente from "@/dados/paciente";
import { formatarData, paraCampoData, paraCampoValor } from "@/lib/formato";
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
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita voltar={prontuario} titulo="Editar paciente" subtitulo={paciente.nome} />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        <FormularioPaciente
          acao={atualizarPaciente.bind(null, paciente.id)}
          valoresIniciais={{
            nome: paciente.nome ?? "",
            dataNascimento: paraCampoData(paciente.dataNascimento),
            endereco: paciente.endereco ?? "",
            valorSessao: paraCampoValor(paciente.valorSessao),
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
      </div>
    </main>
  );
}
