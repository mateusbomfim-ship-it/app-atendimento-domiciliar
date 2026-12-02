import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId, MAX_OBJETIVOS_ATIVOS } from "@/lib/validacao";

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
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo").length;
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
        <h1 className="text-2xl font-semibold tracking-tight">Objetivos</h1>
        <p className="text-sm text-secundario tabular-nums">
          <Link href={prontuario} className="hover:underline">
            {paciente.nome ?? "(anonimizado)"}
          </Link>{" "}
          · {ativos} de {MAX_OBJETIVOS_ATIVOS} ativos
        </p>
      </header>

      <ListaObjetivos pacienteId={paciente.id} objetivos={objetivos} />
    </main>
  );
}
