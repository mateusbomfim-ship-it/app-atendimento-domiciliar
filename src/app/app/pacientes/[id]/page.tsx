import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { GraficoBarras } from "@/componentes/grafico-barras";
import { GraficoObjetivo } from "@/componentes/grafico-objetivo";
import * as dadosAvaliacao from "@/dados/avaliacao";
import * as dadosObjetivo from "@/dados/objetivo";
import type { Objetivo } from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import * as painel from "@/dados/painel";
import * as dadosResponsavel from "@/dados/responsavel";
import { agruparPorPaciente, ESCALA } from "@/lib/evolucao";
import { calcularIdade, formatarData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { alternarSituacaoPaciente } from "../acoes";
import { Anonimizar } from "../anonimizar";
import { Responsaveis } from "../responsaveis";

const ROTULO_MEDIDA = {
  escala_1_5: "escala 1 a 5",
  percentual: "percentual",
  binario: "sim ou não",
} as const;

function ListaDeObjetivos({ titulo, objetivos }: { titulo: string; objetivos: Objetivo[] }) {
  if (objetivos.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-secundario">{titulo}</h3>
      <ul className="flex flex-col gap-2">
        {objetivos.map((objetivo) => (
          <li
            key={objetivo.id}
            className="flex flex-col gap-0.5 rounded-md border border-borda bg-painel p-3"
          >
            <span className="font-medium">{objetivo.descricao}</span>
            <span className="text-sm text-secundario">
              {ROTULO_MEDIDA[objetivo.tipoMedida]}
              {objetivo.metaValor ? ` · meta ${objetivo.metaValor}` : ""} · {objetivo.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function PaginaPaciente({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string | string[] }>;
}) {
  const profissional = await exigirProfissional();
  const { id } = await params;
  // So aceita o valor fixo: o destino do Voltar nunca vem da URL.
  const veioDoPainel = z.literal("painel").safeParse((await searchParams).de).success;

  // O id vem da URL, entao passa pelo Zod antes de virar parametro de query.
  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  // A consulta filtra por profissional_id. Paciente de outro profissional
  // devolve null e vira 404 — a mesma resposta de um id que nao existe, para a
  // tela nao servir de sonda de quais ids existem no sistema.
  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  if (!paciente) notFound();

  const [responsaveis, objetivos, avaliacao, medicoes, semanas] = await Promise.all([
    dadosResponsavel.listarPorPaciente(profissional.id, paciente.id),
    dadosObjetivo.listarPorPaciente(profissional.id, paciente.id),
    dadosAvaliacao.buscarPorPaciente(profissional.id, paciente.id),
    painel.medicoesPorPaciente(profissional.id, paciente.id),
    painel.sessoesPorSemana(profissional.id, paciente.id),
  ]);
  const evolucao = agruparPorPaciente(medicoes).get(paciente.id) ?? [];
  const totalSemanas = semanas.reduce((soma, s) => soma + s.total, 0);

  const anonimizado = paciente.situacao === "anonimizado";
  const inativo = paciente.situacao !== "ativo";
  const planoDefinido = Boolean(avaliacao?.concluidaEm);
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo");
  const encerrados = objetivos.filter((objetivo) => objetivo.status !== "ativo");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <div className="flex flex-col gap-2">
        <Link
          href={veioDoPainel ? `/app?paciente=${paciente.id}` : "/app/pacientes"}
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Voltar
        </Link>

        <div className="flex items-start justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">
            {paciente.nome ?? "(anonimizado)"}
          </h1>
          {anonimizado ? null : (
            <Link href={`/app/pacientes/${paciente.id}/editar`} className="inline-flex min-h-11 items-center text-sm underline">
              Editar
            </Link>
          )}
        </div>

        <dl className="flex flex-col gap-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-secundario">Nascimento</dt>
            <dd>
              {formatarData(paciente.dataNascimento)} ({calcularIdade(paciente.dataNascimento)}{" "}
              anos)
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-secundario">Endereço</dt>
            <dd>{paciente.endereco ?? "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-secundario">Situação</dt>
            <dd>{paciente.situacao}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-secundario">Consentimento</dt>
            <dd>
              {paciente.consentimentoEm
                ? `registrado em ${formatarData(paciente.consentimentoEm)}`
                : "não registrado"}
            </dd>
          </div>
        </dl>
      </div>

      {evolucao.length > 0 || totalSemanas > 0 ? (
        <section className="flex flex-col gap-5">
          <h2 className="text-lg font-semibold">Evolução</h2>
          {evolucao.map((o) => {
            const escala = ESCALA[o.tipoMedida];
            return (
              <div key={o.id} className="flex flex-col gap-1">
                <h3 className="text-sm font-medium text-balance">{o.descricao}</h3>
                <p className="text-xs text-apagado">
                  {o.status === "atingido" ? "Meta atingida" : `Meta ${o.meta === null ? "—" : escala.rotulo(o.meta)}`} ·{" "}
                  {o.pontos.length} medições
                </p>
                <GraficoObjetivo objetivo={o} />
              </div>
            );
          })}
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">Sessões por semana</h3>
            <p className="text-xs text-apagado">Últimas 12 semanas · {totalSemanas} sessões</p>
            {/* mesma ideia do GraficoObjetivo: viewBox escolhido pela largura do container */}
            <div className="@container">
              {[
                [340, "@lg:hidden"],
                [520, "hidden @lg:block"],
              ].map(([largura, classe]) => (
                <div key={largura} className={String(classe)}>
                  <GraficoBarras
                    largura={Number(largura)}
                    rotulo={(v) => (v === 1 ? "1 sessão" : `${v} sessões`)}
                    barras={semanas.map((s) => ({
                      chave: s.semana.toISOString(),
                      legenda: s.semana.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", ""),
                      valor: s.total,
                    }))}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Sessões</h2>
        <Link href={`/app/pacientes/${paciente.id}/sessoes`} className="inline-flex min-h-11 items-center text-sm underline">
          Ver histórico de sessões
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Avaliação inicial</h2>
        {planoDefinido ? (
          <p className="text-sm text-secundario">
            Concluída em {formatarData(avaliacao!.concluidaEm!)}.
          </p>
        ) : (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {avaliacao
              ? "Avaliação em rascunho — o plano terapêutico ainda não foi definido."
              : "O plano terapêutico ainda não foi definido. Comece pela avaliação inicial."}
          </p>
        )}
        <Link href={`/app/pacientes/${paciente.id}/avaliacao`} className="inline-flex min-h-11 items-center text-sm underline">
          {avaliacao ? "Abrir avaliação" : "Iniciar avaliação"}
        </Link>
      </section>

      <Responsaveis
        pacienteId={paciente.id}
        responsaveis={responsaveis}
        podeAdicionar={!anonimizado}
      />

      <section className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">Objetivos</h2>
          <Link href={`/app/pacientes/${paciente.id}/objetivos`} className="inline-flex min-h-11 items-center text-sm underline">
            Gerenciar
          </Link>
        </div>

        {objetivos.length === 0 ? (
          <p className="text-sm text-secundario">
            {planoDefinido
              ? "Nenhum objetivo ainda. Crie a partir da avaliação."
              : "Os objetivos saem da avaliação inicial, depois de concluída."}
          </p>
        ) : (
          <>
            <ListaDeObjetivos titulo="Ativos" objetivos={ativos} />
            {/* Atingido e suspenso somem da tela de registro de sessao, mas o
                historico do paciente continua mostrando os dois. */}
            <ListaDeObjetivos titulo="Histórico" objetivos={encerrados} />
          </>
        )}
      </section>

      {/* Anonimizado e estado final: inativar/reativar nao o alcancam no banco. */}
      {anonimizado ? null : (
        <>
          {/* Paciente nunca e apagado: o dever de guarda do prontuario proibe. */}
          <form action={alternarSituacaoPaciente.bind(null, paciente.id)} className="border-t border-borda pt-4">
            <input type="hidden" name="acao" value={inativo ? "reativar" : "inativar"} />
            <button type="submit" className="inline-flex min-h-11 items-center text-sm underline">
              {inativo ? "Reativar paciente" : "Inativar paciente"}
            </button>
            <p className="mt-1 text-sm text-secundario">
              Inativar tira o paciente da lista sem apagar nada do prontuário.
            </p>
          </form>

          <Anonimizar pacienteId={paciente.id} />
        </>
      )}
    </main>
  );
}
