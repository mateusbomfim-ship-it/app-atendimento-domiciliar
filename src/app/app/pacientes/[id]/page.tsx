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
import * as dadosSessao from "@/dados/sessao";
import { agruparPorPaciente, ESCALA, type ObjetivoComMedicoes } from "@/lib/evolucao";
import { calcularIdade, diasDesde, formatarData, haQuanto } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { alternarSituacaoPaciente } from "../acoes";
import { Anonimizar } from "../anonimizar";
import { ExcluirPaciente } from "../excluir";
import { Responsaveis } from "../responsaveis";
import { iniciarSessao } from "../../sessao/nova/acoes";

const ROTULO_MEDIDA = {
  escala_1_5: "escala 1 a 5",
  percentual: "percentual",
  binario: "sim ou não",
} as const;

const SITUACAO = { ativo: "Ativo", alta: "Alta", inativo: "Inativo", anonimizado: "Anonimizado" } as const;

const STATUS_OBJETIVO = {
  ativo: { rotulo: "Em andamento", classe: "bg-foreground/5 text-secundario" },
  atingido: { rotulo: "Meta atingida", classe: "bg-marca-suave text-marca" },
  suspenso: { rotulo: "Suspenso", classe: "bg-foreground/5 text-apagado" },
} as const;

const ESTILO_LINK = "inline-flex min-h-11 items-center text-sm font-medium text-marca hover:underline";

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Um objetivo com o grafico dentro: substitui a lista e os graficos separados, que repetiam os mesmos objetivos. */
function CartaoObjetivo({ objetivo, evolucao }: { objetivo: Objetivo; evolucao?: ObjetivoComMedicoes }) {
  const escala = ESCALA[objetivo.tipoMedida];
  // Em sim/nao a meta e sempre "Sim": nao diz nada.
  const meta =
    objetivo.metaValor !== null && objetivo.tipoMedida !== "binario" ? escala.rotulo(Number(objetivo.metaValor)) : null;
  const status = STATUS_OBJETIVO[objetivo.status];
  const medicoes = evolucao?.pontos.length ?? 0;

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-borda bg-painel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-medium text-balance">{objetivo.descricao}</h3>
          <p className="text-sm text-secundario">
            {ROTULO_MEDIDA[objetivo.tipoMedida]}
            {meta ? ` · meta ${meta}` : ""}
            {medicoes > 0 ? ` · ${medicoes} ${medicoes === 1 ? "medição" : "medições"}` : ""}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${status.classe}`}>{status.rotulo}</span>
      </div>
      {evolucao && medicoes > 0 ? (
        <GraficoObjetivo objetivo={evolucao} />
      ) : (
        <p className="text-sm text-apagado">Ainda sem medições.</p>
      )}
    </li>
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

  const [responsaveis, objetivos, avaliacao, medicoes, semanas, sessoes] = await Promise.all([
    dadosResponsavel.listarPorPaciente(profissional.id, paciente.id),
    dadosObjetivo.listarPorPaciente(profissional.id, paciente.id),
    dadosAvaliacao.buscarPorPaciente(profissional.id, paciente.id),
    painel.medicoesPorPaciente(profissional.id, paciente.id),
    painel.sessoesPorSemana(profissional.id, paciente.id),
    dadosSessao.listarPorPaciente(profissional.id, paciente.id),
  ]);
  const evolucao = agruparPorPaciente(medicoes).get(paciente.id) ?? [];
  const totalSemanas = semanas.reduce((soma, s) => soma + s.total, 0);

  const anonimizado = paciente.situacao === "anonimizado";
  const inativo = paciente.situacao !== "ativo";
  const planoDefinido = Boolean(avaliacao?.concluidaEm);
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo");
  const encerrados = objetivos.filter((objetivo) => objetivo.status !== "ativo");
  const evolucaoPorObjetivo = new Map(evolucao.map((o) => [o.id, o]));

  // listarPorPaciente ja vem da mais recente para a mais antiga.
  const ultimaVisita = sessoes[0]?.checkinEm ?? null;
  const sessoes30Dias = sessoes.filter((s) => diasDesde(s.checkinEm)! < 30).length;
  const recentes = sessoes.slice(0, 3);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6 lg:max-w-6xl">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <Link
            href={veioDoPainel ? `/app?paciente=${paciente.id}` : "/app/pacientes"}
            className="inline-flex min-h-11 items-center self-start text-sm text-secundario underline"
          >
            Voltar
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{paciente.nome ?? "(anonimizado)"}</h1>
          <p className="flex items-center gap-2 text-sm text-secundario">
            {calcularIdade(paciente.dataNascimento)} anos
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${paciente.situacao === "ativo" ? "bg-marca" : "bg-apagado/60"}`}
              />
              {SITUACAO[paciente.situacao]}
            </span>
          </p>
        </div>

        {anonimizado ? null : (
          <div className="flex gap-2">
            {/* Check-in direto deste paciente; alta e inativo nao recebem sessao. */}
            {inativo ? null : (
              <form action={iniciarSessao.bind(null, paciente.id)} className="flex-1 lg:flex-none">
                <button
                  type="submit"
                  className="flex min-h-12 w-full items-center justify-center rounded-md bg-marca px-5 font-semibold text-marca-contraste transition-colors hover:bg-marca-hover"
                >
                  Nova sessão
                </button>
              </form>
            )}
            <Link
              href={`/app/pacientes/${paciente.id}/editar`}
              className="flex min-h-12 flex-1 items-center justify-center rounded-md border border-borda bg-painel px-5 font-medium transition-colors hover:border-marca hover:text-marca lg:flex-none"
            >
              Editar
            </Link>
          </div>
        )}
      </header>

      {/* Celular: tudo empilhado nesta ordem. Desktop: resumo, responsaveis e cadastro na coluna da direita. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] lg:gap-x-8">
        <section
          aria-label="Resumo"
          className="flex flex-col gap-4 rounded-xl border border-borda bg-painel p-4 lg:col-start-2 lg:row-start-1"
        >
          <dl className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-0.5">
              <dt className="text-sm text-secundario">Última visita</dt>
              <dd className="text-lg font-semibold">{haQuanto(diasDesde(ultimaVisita))}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-sm text-secundario">Sessões em 30 dias</dt>
              <dd className="text-lg font-semibold tabular-nums">{sessoes30Dias}</dd>
            </div>
          </dl>
          <div className="flex flex-col gap-1 border-t border-borda pt-3">
            {planoDefinido ? (
              <p className="text-sm">Avaliação inicial concluída em {formatarData(avaliacao!.concluidaEm!)}</p>
            ) : (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                {avaliacao
                  ? "Avaliação em rascunho — o plano terapêutico ainda não foi definido."
                  : "O plano terapêutico ainda não foi definido. Comece pela avaliação inicial."}
              </p>
            )}
            <Link href={`/app/pacientes/${paciente.id}/avaliacao`} className={`${ESTILO_LINK} self-start`}>
              {avaliacao ? "Abrir avaliação" : "Iniciar avaliação"}
            </Link>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Evolução</h2>
              <Link href={`/app/pacientes/${paciente.id}/objetivos`} className={ESTILO_LINK}>
                Gerenciar objetivos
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
                <ul className="flex flex-col gap-3">
                  {ativos.map((o) => (
                    <CartaoObjetivo key={o.id} objetivo={o} evolucao={evolucaoPorObjetivo.get(o.id)} />
                  ))}
                </ul>
                {/* Atingido e suspenso somem do registro de sessao, mas o historico continua aqui. */}
                {encerrados.length > 0 ? (
                  <>
                    <h3 className="mt-2 text-sm font-medium text-secundario">Encerrados</h3>
                    <ul className="flex flex-col gap-3">
                      {encerrados.map((o) => (
                        <CartaoObjetivo key={o.id} objetivo={o} evolucao={evolucaoPorObjetivo.get(o.id)} />
                      ))}
                    </ul>
                  </>
                ) : null}
              </>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Sessões</h2>
              {sessoes.length > 0 ? (
                <Link href={`/app/pacientes/${paciente.id}/sessoes`} className={ESTILO_LINK}>
                  Ver todas
                </Link>
              ) : null}
            </div>

            {recentes.length === 0 ? (
              <p className="text-sm text-secundario">Nenhuma sessão registrada.</p>
            ) : (
              <ul className="flex flex-col overflow-hidden rounded-xl border border-borda bg-painel">
                {recentes.map((s) => (
                  <li key={s.id} className="border-b border-borda last:border-b-0">
                    <Link
                      href={`/app/sessao/${s.id}`}
                      className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-3 transition-colors hover:bg-foreground/4"
                    >
                      <span className="text-sm font-medium tabular-nums">
                        {formatarData(s.checkinEm)} · {horario(s.checkinEm)}
                        {s.checkoutEm ? `–${horario(s.checkoutEm)}` : " · em andamento"}
                      </span>
                      <span className="line-clamp-1 text-sm text-secundario">
                        {s.observacao?.trim() || "Sem observação"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {totalSemanas > 0 ? (
              <div className="flex flex-col gap-1 pt-2">
                <h3 className="text-sm font-medium">Sessões por semana</h3>
                <p className="text-xs text-apagado">Últimas 12 semanas · {totalSemanas} sessões</p>
                {/* mesma ideia do GraficoObjetivo: viewBox escolhido pela largura do container */}
                <div className="@container">
                  {[
                    [340, "@lg:hidden"],
                    [520, "hidden @lg:block @2xl:hidden"],
                    [740, "hidden @2xl:block"],
                  ].map(([largura, classe]) => (
                    <div key={largura} className={String(classe)}>
                      <GraficoBarras
                        largura={Number(largura)}
                        rotulo={(v) => (v === 1 ? "1 sessão" : `${v} sessões`)}
                        barras={semanas.map((w) => ({
                          chave: w.semana.toISOString(),
                          legenda: w.semana
                            .toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
                            .replace(".", ""),
                          valor: w.total,
                        }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-8 lg:col-start-2 lg:row-start-2">
          <Responsaveis pacienteId={paciente.id} responsaveis={responsaveis} podeAdicionar={!anonimizado} />

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Dados do cadastro</h2>
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex flex-col">
                <dt className="text-secundario">Endereço</dt>
                <dd>{paciente.endereco ?? "—"}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-secundario">Nascimento</dt>
                <dd className="tabular-nums">{formatarData(paciente.dataNascimento)}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-secundario">Consentimento</dt>
                <dd>
                  {paciente.consentimentoEm
                    ? `Registrado em ${formatarData(paciente.consentimentoEm)}`
                    : "Não registrado"}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-secundario">Uso de imagem</dt>
                <dd>
                  {paciente.consentimentoImagemEm
                    ? `Autorizado em ${formatarData(paciente.consentimentoImagemEm)}`
                    : "Não autorizado"}
                </dd>
              </div>
            </dl>
          </section>

          <section aria-label="Ações do cadastro" className="flex flex-col gap-1 border-t border-borda pt-4">
            {/* Anonimizado e estado final: inativar/reativar nao o alcancam no banco. */}
            {anonimizado ? null : (
              <>
                <form action={alternarSituacaoPaciente.bind(null, paciente.id)}>
                  <input type="hidden" name="acao" value={inativo ? "reativar" : "inativar"} />
                  <button type="submit" className="inline-flex min-h-11 items-center text-sm underline">
                    {inativo ? "Reativar paciente" : "Inativar paciente"}
                  </button>
                  <p className="text-sm text-secundario">Inativar tira o paciente da lista sem apagar nada do prontuário.</p>
                </form>
                <Anonimizar pacienteId={paciente.id} />
              </>
            )}
            {/* Disponivel em qualquer situacao: o caso tipico e o anonimizado cujo prazo de guarda venceu. */}
            <ExcluirPaciente pacienteId={paciente.id} />
          </section>
        </div>
      </div>
    </main>
  );
}
