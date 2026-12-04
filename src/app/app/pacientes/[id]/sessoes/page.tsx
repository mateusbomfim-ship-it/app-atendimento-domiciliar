import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as dadosPaciente from "@/dados/paciente";
import * as dadosSessao from "@/dados/sessao";
import type { Sessao } from "@/dados/sessao";
import { formatarData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { iniciarSessao } from "../../../sessao/nova/acoes";

export const metadata: Metadata = { title: "Sessões" };

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function duracao(inicio: Date, fim: Date): string {
  const minutos = Math.round((fim.getTime() - inicio.getTime()) / 60000);
  if (minutos < 60) return `${minutos} min`;
  return `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, "0")}`;
}

function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "Seg, 30/11" */
function diaCurto(data: Date): string {
  const semana = data.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  const dia = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${maiuscula(semana)}, ${dia}`;
}

/** Sessoes ja vem da mais recente para a mais antiga; a ordem dos meses segue. */
function agruparPorMes(sessoes: Sessao[]): { mes: string; sessoes: Sessao[] }[] {
  const grupos = new Map<string, Sessao[]>();
  for (const sessao of sessoes) {
    const mes = maiuscula(sessao.checkinEm.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
    grupos.set(mes, [...(grupos.get(mes) ?? []), sessao]);
  }
  return [...grupos].map(([mes, doMes]) => ({ mes, sessoes: doMes }));
}

function LinhaSessao({ sessao, editavel }: { sessao: Sessao; editavel: boolean }) {
  const aberta = sessao.checkoutEm === null;
  return (
    <li className="flex items-stretch border-b border-borda last:border-b-0">
      <Link
        href={`/app/sessao/${sessao.id}`}
        className={`flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 px-4 py-3 transition-colors hover:bg-foreground/4 ${aberta ? "bg-marca-suave" : ""}`}
      >
        <span className="text-sm font-medium tabular-nums">
          {diaCurto(sessao.checkinEm)} · {horario(sessao.checkinEm)}
          {sessao.checkoutEm
            ? `–${horario(sessao.checkoutEm)} · ${duracao(sessao.checkinEm, sessao.checkoutEm)}`
            : null}
          {aberta ? <span className="text-marca"> · Em andamento</span> : null}
        </span>
        <span className="line-clamp-1 text-sm text-secundario">
          {sessao.observacao?.trim() || "Sem registro de atendimento"}
        </span>
      </Link>
      {editavel && !aberta ? (
        <Link
          href={`/app/sessao/${sessao.id}/editar`}
          className="flex items-center px-4 text-sm font-medium text-marca transition-colors hover:bg-foreground/4"
        >
          Editar
        </Link>
      ) : null}
    </li>
  );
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
  const abertas = sessoes.filter((sessao) => sessao.checkoutEm === null);
  const finalizadas = sessoes.filter((sessao) => sessao.checkoutEm !== null);
  const primeira = sessoes.at(-1);
  const prontuario = `/app/pacientes/${paciente.id}`;

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita
        voltar={prontuario}
        titulo="Sessões"
        subtitulo={
          <>
            {paciente.nome ?? "(anonimizado)"}
            {primeira
              ? ` · ${sessoes.length} ${sessoes.length === 1 ? "sessão" : "sessões"} desde ${formatarData(primeira.checkinEm)}`
              : null}
          </>
        }
        // Mesma acao do prontuario: se ja houver sessao aberta, ela e retomada.
        acao={
          paciente.situacao === "ativo" ? (
            <form action={iniciarSessao.bind(null, paciente.id)}>
              <button type="submit" className="flex min-h-12 items-center gap-2 rounded-xl bg-painel px-5 font-semibold text-marca transition-colors hover:bg-marca-suave">
                Nova sessão
              </button>
            </form>
          ) : null
        }
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        {sessoes.length === 0 ? (
          <p className="text-sm text-secundario">Nenhuma sessão registrada ainda.</p>
        ) : null}

        {abertas.length > 0 ? (
          <ul className="flex flex-col overflow-hidden rounded-xl border border-borda bg-painel">
            {abertas.map((sessao) => (
              <LinhaSessao key={sessao.id} sessao={sessao} editavel={paciente.situacao !== "anonimizado"} />
            ))}
          </ul>
        ) : null}

        {agruparPorMes(finalizadas).map((grupo) => (
          <section key={grupo.mes} className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-secundario tabular-nums">
              {grupo.mes} · {grupo.sessoes.length} {grupo.sessoes.length === 1 ? "sessão" : "sessões"}
            </h2>
            <ul className="flex flex-col overflow-hidden rounded-xl border border-borda bg-painel">
              {grupo.sessoes.map((sessao) => (
                <LinhaSessao key={sessao.id} sessao={sessao} editavel={paciente.situacao !== "anonimizado"} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
