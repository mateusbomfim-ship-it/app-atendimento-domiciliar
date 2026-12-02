import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosPaciente from "@/dados/paciente";
import * as dadosSessao from "@/dados/sessao";
import { formatarData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

export const metadata: Metadata = { title: "Sessões" };

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function duracao(inicio: Date, fim: Date): string {
  const minutos = Math.round((fim.getTime() - inicio.getTime()) / 60000);
  if (minutos < 60) return `${minutos} min`;
  return `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, "0")}`;
}

export default async function PaginaSessoes({ params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  if (!paciente) notFound();

  // Mais recente primeiro: a sessao de hoje e a que interessa.
  const sessoes = await dadosSessao.listarPorPaciente(profissional.id, paciente.id);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4 md:max-w-2xl md:p-6">
      <div className="flex flex-col gap-2">
        <Link href={`/app/pacientes/${paciente.id}`} className="inline-flex min-h-11 items-center text-sm underline">
          Voltar para o paciente
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Sessões</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {paciente.nome ?? "(anonimizado)"}
        </p>
      </div>

      {sessoes.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Nenhuma sessão registrada ainda.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sessoes.map((sessao) => (
            <li key={sessao.id}>
              <Link
                href={`/app/sessao/${sessao.id}`}
                className="flex min-h-14 flex-col justify-center gap-0.5 rounded-md border border-borda bg-painel p-3"
              >
                <span className="font-medium">{formatarData(sessao.checkinEm)}</span>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">
                  {sessao.checkoutEm
                    ? `${horario(sessao.checkinEm)} — ${horario(sessao.checkoutEm)} · ${duracao(sessao.checkinEm, sessao.checkoutEm)}`
                    : `entrada ${horario(sessao.checkinEm)} · em aberto`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
