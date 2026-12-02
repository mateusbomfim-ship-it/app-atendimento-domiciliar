import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { ListaObjetivos } from "./lista-objetivos";

export const metadata: Metadata = { title: "Objetivos" };

export default async function PaginaObjetivos({ params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  if (!paciente) notFound();

  // A lista completa, nao so os ativos: esta e a tela de gestao, e e daqui que
  // se reativa um objetivo suspenso.
  const objetivos = await dadosObjetivo.listarPorPaciente(profissional.id, paciente.id);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4 md:max-w-2xl md:p-6">
      <div className="flex flex-col gap-2">
        <Link href={`/app/pacientes/${paciente.id}`} className="inline-flex min-h-11 items-center text-sm underline">
          Voltar para o paciente
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Objetivos</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {paciente.nome ?? "(anonimizado)"}
        </p>
      </div>

      <ListaObjetivos pacienteId={paciente.id} objetivos={objetivos} />
    </main>
  );
}
