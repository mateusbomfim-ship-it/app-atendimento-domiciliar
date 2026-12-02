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
import { FormularioAvaliacao } from "./formulario-avaliacao";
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

  const concluida = Boolean(avaliacao?.concluidaEm);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <div className="flex flex-col gap-2">
        <Link href={`/app/pacientes/${paciente.id}`} className="inline-flex min-h-11 items-center text-sm underline">
          Voltar para o paciente
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Avaliação inicial</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {paciente.nome ?? "(anonimizado)"}
        </p>

        {concluida ? (
          <p className="rounded-md bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
            Concluída em {formatarData(avaliacao!.concluidaEm!)}. Os campos estão bloqueados —
            reabra para editar.
          </p>
        ) : null}
      </div>

      <FormularioAvaliacao
        pacienteId={paciente.id}
        somenteLeitura={concluida}
        valoresIniciais={{
          realizadaEm: avaliacao
            ? paraCampoData(avaliacao.realizadaEm)
            : paraCampoData(new Date()),
          demanda: avaliacao?.demanda ?? "",
          historico: avaliacao?.historico ?? "",
          observacaoClinica: avaliacao?.observacaoClinica ?? "",
          hipotese: avaliacao?.hipotese ?? "",
        }}
      />

      {concluida ? (
        <>
          <form action={reabrirAvaliacao.bind(null, paciente.id)}>
            <button type="submit" className="inline-flex min-h-11 items-center text-sm underline">
              Reabrir avaliação para editar
            </button>
          </form>

          <ObjetivosDaAvaliacao pacienteId={paciente.id} objetivos={objetivos} />
        </>
      ) : null}
    </main>
  );
}
