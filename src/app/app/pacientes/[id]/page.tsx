import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import { GraficoBarras } from "@/componentes/grafico-barras";
import { Iniciais } from "@/componentes/iniciais";
import * as dadosAvaliacao from "@/dados/avaliacao";
import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosPaciente from "@/dados/paciente";
import * as painel from "@/dados/painel";
import * as dadosResponsavel from "@/dados/responsavel";
import * as dadosSessao from "@/dados/sessao";
import { prazoVencido } from "@/lib/evolucao";
import { calcularIdade, diasDesde, formatarData, formatarMoeda, haQuanto } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId, ROTULO_PRAZO } from "@/lib/validacao";

import { alternarSituacaoPaciente } from "../acoes";
import { ListaObjetivos } from "./avaliacao/lista-objetivos";
import { Anonimizar } from "../anonimizar";
import { ExcluirPaciente } from "../excluir";
import { Responsaveis } from "../responsaveis";
import { iniciarSessao } from "../../sessao/nova/acoes";

const SITUACAO = { ativo: "Ativo", alta: "Alta", inativo: "Inativo", anonimizado: "Anonimizado" } as const;

const STATUS_OBJETIVO = {
  ativo: { rotulo: "Em andamento", classe: "bg-foreground/5 text-secundario" },
  atingido: { rotulo: "Meta atingida", classe: "bg-marca-suave text-marca" },
  suspenso: { rotulo: "Suspenso", classe: "bg-foreground/5 text-apagado" },
} as const;

const ABAS = [
  ["resumo", "Resumo"],
  ["objetivos", "Objetivos"],
  ["sessoes", "Sessões"],
  ["cadastro", "Cadastro"],
] as const;
// Valor fora da lista (ou ausente) cai no Resumo: a aba nunca vira 404.
const esquemaAba = z.enum(["resumo", "objetivos", "sessoes", "cadastro"]).catch("resumo");

const ESTILO_LINK = "inline-flex min-h-11 items-center text-sm font-medium text-marca hover:underline";

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export default async function PaginaPaciente({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string | string[]; aba?: string | string[] }>;
}) {
  const profissional = await exigirProfissional();
  const { id } = await params;
  const parametros = await searchParams;
  // So aceita o valor fixo: o destino do Voltar nunca vem da URL.
  const veioDoPainel = z.literal("painel").safeParse(parametros.de).success;
  const aba = esquemaAba.parse(parametros.aba);

  // O id vem da URL, entao passa pelo Zod antes de virar parametro de query.
  const pacienteId = esquemaId.safeParse(id);
  if (!pacienteId.success) notFound();

  // A consulta filtra por profissional_id. Paciente de outro profissional
  // devolve null e vira 404 — a mesma resposta de um id que nao existe, para a
  // tela nao servir de sonda de quais ids existem no sistema.
  const paciente = await dadosPaciente.buscarPorId(profissional.id, pacienteId.data);
  if (!paciente) notFound();

  const [responsaveis, objetivos, avaliacao, semanas, sessoes] = await Promise.all([
    dadosResponsavel.listarPorPaciente(profissional.id, paciente.id),
    dadosObjetivo.listarPorPaciente(profissional.id, paciente.id),
    dadosAvaliacao.buscarPorPaciente(profissional.id, paciente.id),
    painel.sessoesPorSemana(profissional.id, paciente.id),
    dadosSessao.listarPorPaciente(profissional.id, paciente.id),
  ]);
  const totalSemanas = semanas.reduce((soma, s) => soma + s.total, 0);

  const anonimizado = paciente.situacao === "anonimizado";
  const inativo = paciente.situacao !== "ativo";
  const planoDefinido = Boolean(avaliacao?.concluidaEm);

  // listarPorPaciente ja vem da mais recente para a mais antiga.
  const ultimaVisita = sessoes[0]?.checkinEm ?? null;
  const sessoes30Dias = sessoes.filter((s) => diasDesde(s.checkinEm)! < 30).length;
  const recentes = sessoes.slice(0, 5);

  const base = `/app/pacientes/${paciente.id}`;
  const linkAba = (chave: string) => {
    const busca = new URLSearchParams();
    if (chave !== "resumo") busca.set("aba", chave);
    if (veioDoPainel) busca.set("de", "painel");
    return busca.size > 0 ? `${base}?${busca}` : base;
  };
  const podeAtender = !inativo && !anonimizado;
  const botaoNovaSessao = (classe: string) => (
    <form action={iniciarSessao.bind(null, paciente.id)} className={classe}>
      <button
        type="submit"
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-marca px-5 font-semibold text-marca-contraste shadow-lg shadow-foreground/10 transition-colors hover:bg-marca-hover md:bg-painel md:text-marca md:shadow-none md:hover:bg-marca-suave"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nova sessão
      </button>
    </form>
  );

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina
        voltar={veioDoPainel ? `/app?paciente=${paciente.id}` : "/app/pacientes"}
        acaoTopo={
          anonimizado ? null : (
            <Link href={`${base}/editar`} className="flex min-h-11 items-center px-2 text-sm font-medium underline-offset-4 hover:underline">
              Editar
            </Link>
          )
        }
        inicio={<Iniciais nome={paciente.nome} apagado={inativo} grande />}
        titulo={paciente.nome ?? "(anonimizado)"}
        subtitulo={
          <>
            {calcularIdade(paciente.dataNascimento)} anos · {SITUACAO[paciente.situacao]} · {sessoes30Dias}{" "}
            {sessoes30Dias === 1 ? "sessão" : "sessões"} em 30 dias
          </>
        }
        // Check-in direto deste paciente; alta e inativo nao recebem sessao.
        acao={podeAtender ? botaoNovaSessao("hidden md:block") : null}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-4 sm:px-6 md:py-6">
        {/* Abas por URL: o voltar do celular e os links funcionam sem estado no cliente. */}
        <nav aria-label="Seções da ficha" className="flex gap-1 rounded-xl bg-foreground/5 p-1 md:self-start">
          {ABAS.map(([chave, rotulo]) => (
            <Link
              key={chave}
              href={linkAba(chave)}
              aria-current={aba === chave ? "page" : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-2 text-sm transition-colors md:flex-none md:px-5 ${
                aba === chave ? "bg-painel font-semibold text-foreground shadow-sm" : "text-secundario hover:text-foreground"
              }`}
            >
              {rotulo}
            </Link>
          ))}
        </nav>

        {aba === "resumo" ? (
          <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
            <section aria-label="Resumo" className="flex flex-col gap-4 rounded-2xl border border-borda bg-painel p-4">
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
                <Link href={`${base}/avaliacao`} className={`${ESTILO_LINK} self-start`}>
                  {avaliacao ? "Abrir avaliação" : "Iniciar avaliação"}
                </Link>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Objetivos</h2>
                <Link href={linkAba("objetivos")} className={ESTILO_LINK}>
                  Ver objetivos
                </Link>
              </div>
              {objetivos.length === 0 ? (
                <p className="text-sm text-secundario">Os objetivos são definidos na avaliação inicial.</p>
              ) : (
                <ul className="flex flex-col overflow-hidden rounded-2xl border border-borda bg-painel">
                  {objetivos
                    .filter((o) => o.status !== "suspenso")
                    .map((o) => {
                      const status = STATUS_OBJETIVO[o.status];
                      return (
                        <li key={o.id} className="flex items-start justify-between gap-3 border-b border-borda px-4 py-3 last:border-b-0">
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-sm font-medium text-balance">{o.descricao}</span>
                            <span className={`text-xs ${prazoVencido(o) ? "font-medium text-destaque" : "text-apagado"}`}>
                              {o.prazo ? ROTULO_PRAZO[o.prazo] : "Sem prazo definido"}
                              {prazoVencido(o) ? " · prazo vencido" : ""}
                            </span>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${status.classe}`}>{status.rotulo}</span>
                        </li>
                      );
                    })}
                </ul>
              )}
            </section>

            {recentes[0] ? (
              <section className="flex flex-col gap-3 md:col-start-1">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Última sessão</h2>
                  <Link href={linkAba("sessoes")} className={ESTILO_LINK}>
                    Ver sessões
                  </Link>
                </div>
                <ListaSessoes sessoes={recentes.slice(0, 1)} />
              </section>
            ) : null}
          </div>
        ) : null}

        {aba === "objetivos" ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Objetivos</h2>
              <Link href={`${base}/avaliacao`} className={ESTILO_LINK}>
                Abrir avaliação
              </Link>
            </div>
            {objetivos.length === 0 ? (
              <p className="text-sm text-secundario">Os objetivos são definidos na avaliação inicial.</p>
            ) : (
              <ListaObjetivos pacienteId={paciente.id} objetivos={objetivos} somenteStatus />
            )}
          </section>
        ) : null}

        {aba === "sessoes" ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Sessões</h2>
              {sessoes.length > recentes.length ? (
                <Link href={`${base}/sessoes`} className={ESTILO_LINK}>
                  Ver todas ({sessoes.length})
                </Link>
              ) : null}
            </div>

            {recentes.length === 0 ? (
              <p className="text-sm text-secundario">Nenhuma sessão registrada.</p>
            ) : (
              <ListaSessoes sessoes={recentes} />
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
        ) : null}

        {aba === "cadastro" ? (
          <div className="flex flex-col gap-8 md:grid md:grid-cols-2 md:items-start">
            <Responsaveis pacienteId={paciente.id} responsaveis={responsaveis} podeAdicionar={!anonimizado} />

            <div className="flex flex-col gap-8">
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
                    <dt className="text-secundario">Valor da sessão</dt>
                    <dd className="tabular-nums">
                      {paciente.valorSessao === null ? "Não definido" : formatarMoeda(paciente.valorSessao)}
                    </dd>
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
        ) : null}
      </div>

      {/* Celular: fixo logo acima da navegacao do rodape, no alcance do polegar. */}
      {podeAtender ? (
        <>
          <div aria-hidden="true" className="h-16 md:hidden" />
          <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 px-4 sm:bottom-6 md:hidden">
            {botaoNovaSessao("")}
          </div>
        </>
      ) : null}
    </main>
  );
}

function ListaSessoes({ sessoes }: { sessoes: { id: string; checkinEm: Date; checkoutEm: Date | null; observacao: string | null }[] }) {
  return (
    <ul className="flex flex-col overflow-hidden rounded-2xl border border-borda bg-painel">
      {sessoes.map((s) => (
        <li key={s.id} className="border-b border-borda last:border-b-0">
          <Link
            href={`/app/sessao/${s.id}`}
            className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-3 transition-colors hover:bg-foreground/4"
          >
            <span className="text-sm font-medium tabular-nums">
              {formatarData(s.checkinEm)} · {horario(s.checkinEm)}
              {s.checkoutEm ? `–${horario(s.checkoutEm)}` : " · em andamento"}
            </span>
            <span className="line-clamp-1 text-sm text-secundario">{s.observacao?.trim() || "Sem registro de atendimento"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
