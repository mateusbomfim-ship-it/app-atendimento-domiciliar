import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosAvaliacao from "@/dados/avaliacao";
import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import { formatarData, paraCampoData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { reabrirAvaliacao } from "./acoes";
import { FormularioAvaliacao, LeituraAvaliacao } from "./formulario-avaliacao";
import { ObjetivosDaAvaliacao } from "./objetivos-da-avaliacao";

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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <header className="flex flex-col gap-1">
        <Link
          href={prontuario}
          className="inline-flex min-h-11 items-center self-start text-sm text-secundario underline"
        >
          Voltar
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Avaliação inicial</h1>
            <p className="text-sm text-secundario tabular-nums">
              <Link href={prontuario} className="hover:underline">
                {paciente.nome ?? "(anonimizado)"}
              </Link>{" "}
              ·{" "}
              {concluidaEm && avaliacao
                ? `Realizada em ${formatarData(avaliacao.realizadaEm)} · concluída em ${formatarData(concluidaEm)}`
                : "Em preenchimento"}
            </p>
          </div>
          {concluidaEm ? (
            <form action={reabrirAvaliacao.bind(null, paciente.id)}>
              <button
                type="submit"
                className="min-h-11 rounded-md border border-borda px-4 text-sm font-medium transition-colors hover:bg-foreground/5"
              >
                Reabrir para editar
              </button>
            </form>
          ) : null}
        </div>
      </header>

      {concluidaEm ? (
        <>
          <LeituraAvaliacao conteudo={conteudo} />
          <ObjetivosDaAvaliacao pacienteId={paciente.id} objetivos={objetivos} />
        </>
      ) : (
        <FormularioAvaliacao
          pacienteId={paciente.id}
          valoresIniciais={{
            realizadaEm: paraCampoData(avaliacao ? avaliacao.realizadaEm : new Date()),
            ...conteudo,
          }}
        />
      )}
    </main>
  );
}
