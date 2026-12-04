import type { Metadata } from "next";
import Link from "next/link";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import { GraficoBarras } from "@/componentes/grafico-barras";
import * as gestao from "@/dados/gestao";
import { diasDesde, formatarMoeda, haQuanto } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { dataCurta, hoje, inicioDoMes, lerPeriodo, mesesComparados } from "@/lib/periodo";

export const metadata: Metadata = { title: "Gestão" };

const DIAS_DA_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function atalhos(dia: string) {
  return [
    { rotulo: "Este mês", de: inicioDoMes(dia, 0) },
    { rotulo: "3 meses", de: inicioDoMes(dia, 2) },
    { rotulo: "12 meses", de: inicioDoMes(dia, 11) },
    { rotulo: "Este ano", de: `${dia.slice(0, 4)}-01-01` },
  ].map((atalho) => ({ ...atalho, ate: dia }));
}

function mesCurto(mes: Date): string {
  const nome = mes.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return `${nome}/${String(mes.getFullYear()).slice(2)}`;
}

function reaisCurto(valor: number): string {
  if (valor < 1000) return String(Math.round(valor));
  return `${(valor / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
}

function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function nomeDoMes(iso: string): string {
  const [ano, mes] = iso.split("-").map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
}

/** "▲ 20%" contra o mes anterior; sem base de comparacao, nada. */
function Variacao({
  atual,
  anterior,
  mes,
  neutro = false,
}: {
  atual: number | null;
  anterior: number | null;
  mes: string;
  neutro?: boolean;
}) {
  if (atual === null || !anterior) {
    return <dd className="text-xs text-apagado">sem base em {mes}</dd>;
  }
  const pct = Math.round(((atual - anterior) / anterior) * 100);
  const cor = neutro ? "text-secundario" : pct > 0 ? "text-marca" : pct < 0 ? "text-destaque" : "text-secundario";
  return (
    <dd className={`text-xs font-medium tabular-nums ${cor}`}>
      {pct > 0 ? "▲" : pct < 0 ? "▼" : "="} {pct > 0 ? "+" : ""}
      {pct}% <span className="font-normal text-apagado">vs {mes}</span>
    </dd>
  );
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

function Indicador({ rotulo, valor, detalhe }: { rotulo: string; valor: React.ReactNode; detalhe?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-borda bg-painel p-4">
      <dt className="text-xs text-apagado">{rotulo}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{valor}</dd>
      {detalhe ? <dd className="text-xs text-secundario">{detalhe}</dd> : null}
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

export default async function PaginaGestao({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string }>;
}) {
  const profissional = await exigirProfissional();
  const busca = await searchParams;

  const dia = hoje();
  const { periodo, erro: erroPeriodo } = lerPeriodo(busca);
  const consulta = new URLSearchParams(periodo).toString();

  const comparacao = mesesComparados(periodo.ate);
  const [resumo, meses, semana, pacientes, carteira, mesAtual, mesAnterior] = await Promise.all([
    gestao.resumoAtendimentos(profissional.id, periodo),
    gestao.porMes(profissional.id, periodo),
    gestao.porDiaDaSemana(profissional.id, periodo),
    gestao.porPaciente(profissional.id, periodo),
    gestao.carteira(profissional.id, periodo),
    gestao.resumoAtendimentos(profissional.id, comparacao.atual),
    gestao.resumoAtendimentos(profissional.id, comparacao.anterior),
  ]);
  const mesAnt = nomeDoMes(comparacao.anterior.de).slice(0, 3);
  const numero = (v: string | number | null) => (v === null ? null : Number(v));
  const maxDia = Math.max(1, ...semana.map((d) => d.sessoes));

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina
        titulo="Gestão"
        subtitulo={`${dataCurta(periodo.de)} a ${dataCurta(periodo.ate)}`}
        acao={
          <div className="flex flex-wrap gap-2">
            {/* <a download>, nao <Link>: a rota devolve arquivo, nao pagina. */}
            <a
              href={`/app/gestao/relatorio.pdf?${consulta}`}
              download
              className="flex min-h-12 items-center rounded-xl bg-painel px-5 font-semibold text-marca transition-colors hover:bg-marca-suave"
            >
              Baixar PDF
            </a>
            <a
              href={`/app/gestao/sessoes.csv?${consulta}`}
              download
              className="flex min-h-12 items-center rounded-xl border border-marca-contraste/40 px-5 font-semibold transition-colors hover:bg-marca-contraste/10"
            >
              Exportar CSV
            </a>
          </div>
        }
      />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 sm:p-6">
        <section aria-label="Período" className="flex flex-col gap-3">
          <nav aria-label="Atalhos de período" className="flex flex-wrap gap-2">
            {atalhos(dia).map((atalho) => {
              const ativo = atalho.de === periodo.de && atalho.ate === periodo.ate;
              return (
                <Link
                  key={atalho.rotulo}
                  href={`/app/gestao?de=${atalho.de}&ate=${atalho.ate}`}
                  aria-current={ativo ? "true" : undefined}
                  className={`flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${
                    ativo ? "border-marca bg-marca-suave text-marca" : "border-borda text-secundario"
                  }`}
                >
                  {atalho.rotulo}
                </Link>
              );
            })}
          </nav>
          {/* GET: o periodo fica na URL, e o mesmo link serve para exportar depois. */}
          <form className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-secundario">De</span>
              <input
                name="de"
                type="date"
                max={dia}
                defaultValue={periodo.de}
                className="min-h-11 rounded-md border border-campo bg-painel px-3 text-base"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-secundario">Até</span>
              <input
                name="ate"
                type="date"
                max={dia}
                defaultValue={periodo.ate}
                className="min-h-11 rounded-md border border-campo bg-painel px-3 text-base"
              />
            </label>
            <button type="submit" className="min-h-11 rounded-md bg-marca px-4 font-medium text-marca-contraste">
              Aplicar
            </button>
          </form>
          {erroPeriodo ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {erroPeriodo}. Mostrando os últimos 12 meses.
            </p>
          ) : null}
        </section>

        <Secao titulo="Mês atual">
          <p className="-mt-2 text-sm text-secundario">
            {comparacao.mesInteiro
              ? `${maiuscula(nomeDoMes(comparacao.atual.de))} comparado a ${nomeDoMes(comparacao.anterior.de)} inteiro.`
              : `${maiuscula(nomeDoMes(comparacao.atual.de))} até o dia ${Number(comparacao.atual.ate.slice(8))}, comparado ao mesmo trecho de ${nomeDoMes(comparacao.anterior.de)}.`}
          </p>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { rotulo: "Sessões", valor: String(mesAtual.sessoes), atual: mesAtual.sessoes, anterior: mesAnterior.sessoes },
              {
                rotulo: "Receita estimada",
                valor: formatarMoeda(mesAtual.receita),
                atual: numero(mesAtual.receita),
                anterior: numero(mesAnterior.receita),
              },
              {
                rotulo: "Valor médio por sessão",
                valor: mesAtual.ticketMedio === null ? "—" : formatarMoeda(mesAtual.ticketMedio),
                atual: numero(mesAtual.ticketMedio),
                anterior: numero(mesAnterior.ticketMedio),
              },
              {
                rotulo: "Duração média",
                valor: mesAtual.duracaoMediaMin === null ? "—" : `${mesAtual.duracaoMediaMin} min`,
                atual: mesAtual.duracaoMediaMin,
                anterior: mesAnterior.duracaoMediaMin,
                // Sessao mais longa nao e melhor nem pior: a variacao fica sem cor.
                neutro: true,
              },
            ].map((c) => (
              <div key={c.rotulo} className="flex flex-col gap-1 rounded-xl border border-borda bg-painel p-4">
                <dt className="text-xs text-apagado">{c.rotulo}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{c.valor}</dd>
                <Variacao atual={c.atual} anterior={c.anterior} mes={mesAnt} neutro={"neutro" in c} />
              </div>
            ))}
          </dl>
        </Secao>

        <Secao titulo="Atendimentos e receita">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Sessões realizadas" valor={resumo.sessoes} />
            <Indicador
              rotulo="Receita estimada"
              valor={formatarMoeda(resumo.receita)}
              detalhe={
                resumo.sessoesSemValor > 0
                  ? `${plural(resumo.sessoesSemValor, "sessão sem valor", "sessões sem valor")} fora da conta`
                  : undefined
              }
            />
            <Indicador
              rotulo="Valor médio por sessão"
              valor={resumo.ticketMedio === null ? "—" : formatarMoeda(resumo.ticketMedio)}
            />
            <Indicador
              rotulo="Duração média"
              valor={resumo.duracaoMediaMin === null ? "—" : `${resumo.duracaoMediaMin} min`}
            />
          </dl>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-xl border border-borda bg-painel p-4">
              <h3 className="text-sm font-medium text-secundario">Sessões por mês</h3>
              <GraficoBarras
                largura={400}
                rotulo={(v) => plural(v, "sessão", "sessões")}
                barras={meses.map((m) => ({ chave: m.mes.toISOString(), legenda: mesCurto(m.mes), valor: m.sessoes }))}
              />
            </div>
            <div className="flex flex-col gap-2 rounded-xl border border-borda bg-painel p-4">
              <h3 className="text-sm font-medium text-secundario">Receita por mês (R$)</h3>
              <GraficoBarras
                largura={400}
                rotulo={formatarMoeda}
                valorCurto={reaisCurto}
                barras={meses.map((m) => ({
                  chave: m.mes.toISOString(),
                  legenda: mesCurto(m.mes),
                  valor: Number(m.receita),
                }))}
              />
            </div>
          </div>
        </Secao>

        <Secao titulo="Carteira de pacientes">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Ativos" valor={carteira.ativos} />
            <Indicador rotulo="Novos no período" valor={carteira.novosNoPeriodo} />
            <Indicador rotulo="Com alta" valor={carteira.alta} />
            <Indicador rotulo="Inativos" valor={carteira.inativos} />
          </dl>
          <div className="flex flex-col gap-2 rounded-xl border border-borda bg-painel p-4">
            <h3 className="text-sm font-medium text-secundario">
              Ativos sem visita há mais de {gestao.DIAS_SEM_VISITA} dias
            </h3>
            {carteira.semVisita.length === 0 ? (
              <p className="text-sm text-secundario">Nenhum. Todos os ativos foram atendidos recentemente.</p>
            ) : (
              <ul className="flex flex-col">
                {carteira.semVisita.map((p) => (
                  <li key={p.id} className="border-b border-borda last:border-b-0">
                    <Link
                      href={`/app/pacientes/${p.id}`}
                      className="flex min-h-11 items-center justify-between gap-3 text-sm hover:text-marca"
                    >
                      <span className="font-medium">{p.nome}</span>
                      <span className="text-secundario tabular-nums">
                        {p.ultimaSessao ? haQuanto(diasDesde(p.ultimaSessao)) : "Nunca atendido"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Secao>

        <Secao titulo="Produtividade">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Pacientes atendidos" valor={resumo.pacientesAtendidos} />
            <Indicador
              rotulo="Sessões por paciente"
              valor={
                resumo.pacientesAtendidos === 0
                  ? "—"
                  : (resumo.sessoes / resumo.pacientesAtendidos).toLocaleString("pt-BR", { maximumFractionDigits: 1 })
              }
              detalhe="média no período"
            />
          </dl>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-xl border border-borda bg-painel p-4">
              <h3 className="text-sm font-medium text-secundario">Sessões por dia da semana</h3>
              <ul className="flex flex-col gap-1.5">
                {semana.map((d) => (
                  <li key={d.dia} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-sm">
                    <span className="text-secundario">{DIAS_DA_SEMANA[d.dia - 1]}</span>
                    <span className="h-3 rounded-full bg-foreground/5">
                      <span
                        className="block h-3 rounded-full bg-marca"
                        style={{ width: `${(d.sessoes / maxDia) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{d.sessoes}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-2 rounded-xl border border-borda bg-painel p-4">
              <h3 className="text-sm font-medium text-secundario">Sessões por paciente</h3>
              {pacientes.length === 0 ? (
                <p className="text-sm text-secundario">Nenhuma sessão finalizada no período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sr-only">
                    <tr>
                      <th>Paciente</th>
                      <th>Sessões</th>
                      <th>Receita</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pacientes.map((p) => (
                      <tr key={p.pacienteId} className="border-b border-borda last:border-b-0">
                        <td className="py-2 pr-2">
                          {p.nome ? (
                            <Link href={`/app/pacientes/${p.pacienteId}`} className="font-medium hover:text-marca">
                              {p.nome}
                            </Link>
                          ) : (
                            <span className="text-secundario">Paciente anonimizado</span>
                          )}
                        </td>
                        <td className="py-2 text-right tabular-nums">{p.sessoes}</td>
                        <td className="py-2 pl-3 text-right tabular-nums text-secundario">
                          {formatarMoeda(p.receita)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </Secao>
      </div>
    </main>
  );
}
