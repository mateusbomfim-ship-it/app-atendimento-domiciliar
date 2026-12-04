import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as dadosAvaliacao from "@/dados/avaliacao";
import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import { formatarData, paraCampoData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { reabrirAvaliacao } from "./acoes";
import { FormularioAvaliacao, LeituraAvaliacao } from "./formulario-avaliacao";
import { ListaObjetivos } from "./lista-objetivos";

export const metadata: Metadata = { title: "Avaliação inicial" };

export default async function PaginaAvaliacao({ params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  // Confirma a posse do paciente antes de qualquer coisa. As consultas de
  // avaliacao e objetivo tambem filtram por profissional, mas sem este 404 a
  // pagina existiria (vazia) para um id de outro profissional.
  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  if (!paciente) notFound();

  const [avaliacao, objetivos] = await Promise.all([
    dadosAvaliacao.buscarPorPaciente(profissional.id, paciente.id),
    dadosObjetivo.listarPorPaciente(profissional.id, paciente.id),
  ]);

  const concluidaEm = avaliacao?.concluidaEm ?? null;
  const prontuario = `/app/pacientes/${paciente.id}`;
  const conteudo = {
    demanda: avaliacao?.demanda ?? "",
    historico: avaliacao?.historico ?? "",
    observacaoClinica: avaliacao?.observacaoClinica ?? "",
    hipotese: avaliacao?.hipotese ?? "",
  };

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita
        voltar={prontuario}
        titulo="Avaliação inicial"
        subtitulo={
          <>
            {paciente.nome ?? "(anonimizado)"} ·{" "}
            {concluidaEm && avaliacao
              ? `Realizada em ${formatarData(avaliacao.realizadaEm)} · concluída em ${formatarData(concluidaEm)}`
              : "Em preenchimento"}
          </>
        }
        acao={
          concluidaEm ? (
            <form action={reabrirAvaliacao.bind(null, paciente.id)}>
              <button type="submit" className="flex min-h-12 items-center gap-2 rounded-xl bg-painel px-5 font-semibold text-marca transition-colors hover:bg-marca-suave">
                Reabrir para editar
              </button>
            </form>
          ) : null
        }
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        {concluidaEm ? (
          <LeituraAvaliacao conteudo={conteudo} />
        ) : (
          <FormularioAvaliacao
            pacienteId={paciente.id}
            valoresIniciais={{
              realizadaEm: paraCampoData(avaliacao ? avaliacao.realizadaEm : new Date()),
              ...conteudo,
            }}
          />
        )}
        {/* Fora do formulario da avaliacao: cada objetivo tem o seu, e HTML nao aninha <form>. */}
        <section className="flex flex-col gap-3 border-t border-borda pt-6">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-semibold">Objetivos terapêuticos</h2>
            <p className="text-sm text-secundario">O prazo conta a partir da data da avaliação.</p>
          </div>
          <ListaObjetivos pacienteId={paciente.id} objetivos={objetivos} somenteStatus={Boolean(concluidaEm)} />
        </section>
      </div>
    </main>
  );
}
