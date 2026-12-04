import type { ResumoAtendimentos } from "@/dados/gestao";

import { formatarMoeda } from "./formato";
import type { mesesComparados } from "./periodo";

type Comparacao = ReturnType<typeof mesesComparados>;

export type CartaoComparado = {
  rotulo: string;
  valor: string;
  /** Percentual inteiro contra o mes anterior; null sem base (anterior zero ou vazio). */
  variacao: number | null;
  /** Sem juizo de melhor ou pior (ex.: duracao). */
  neutro: boolean;
};

function nomeDoMes(iso: string): string {
  const [ano, mes] = iso.split("-").map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
}

/** "nov" */
export function mesAnteriorCurto(comparacao: Comparacao): string {
  return nomeDoMes(comparacao.anterior.de).slice(0, 3);
}

/** "Dezembro até o dia 4, comparado ao mesmo trecho de novembro." */
export function descreverComparacao(comparacao: Comparacao): string {
  const atual = nomeDoMes(comparacao.atual.de);
  const titulo = atual.charAt(0).toUpperCase() + atual.slice(1);
  const anterior = nomeDoMes(comparacao.anterior.de);
  return comparacao.mesInteiro
    ? `${titulo} comparado a ${anterior} inteiro.`
    : `${titulo} até o dia ${Number(comparacao.atual.ate.slice(8))}, comparado ao mesmo trecho de ${anterior}.`;
}

export function variacaoPercentual(atual: number | null, anterior: number | null): number | null {
  if (atual === null || !anterior) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

export function cartoesDoMes(atual: ResumoAtendimentos, anterior: ResumoAtendimentos): CartaoComparado[] {
  const numero = (v: string | number | null) => (v === null ? null : Number(v));
  return [
    { rotulo: "Sessões", valor: String(atual.sessoes), variacao: variacaoPercentual(atual.sessoes, anterior.sessoes), neutro: false },
    {
      rotulo: "Receita estimada",
      valor: formatarMoeda(atual.receita),
      variacao: variacaoPercentual(numero(atual.receita), numero(anterior.receita)),
      neutro: false,
    },
    {
      rotulo: "Valor médio por sessão",
      valor: atual.ticketMedio === null ? "—" : formatarMoeda(atual.ticketMedio),
      variacao: variacaoPercentual(numero(atual.ticketMedio), numero(anterior.ticketMedio)),
      neutro: false,
    },
    {
      rotulo: "Duração média",
      valor: atual.duracaoMediaMin === null ? "—" : `${atual.duracaoMediaMin} min`,
      variacao: variacaoPercentual(atual.duracaoMediaMin, anterior.duracaoMediaMin),
      // Sessao mais longa nao e melhor nem pior: a variacao fica sem cor.
      neutro: true,
    },
  ];
}
