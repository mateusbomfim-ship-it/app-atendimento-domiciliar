/**
 * Leitura dos objetivos para o painel inicial e o prontuario.
 * A data de vencimento vem do banco (`VENCE_EM` em src/dados/objetivo.ts).
 */

import type { Objetivo } from "@/dados/objetivo";

/** Ativo e com o prazo ja passado. Atingido ou suspenso nunca vence. */
export function prazoVencido(objetivo: Pick<Objetivo, "status" | "venceEm">, hoje = new Date()): boolean {
  return objetivo.status === "ativo" && objetivo.venceEm !== null && objetivo.venceEm < hoje;
}

/** Fatia dos objetivos encerrados como atingidos, em %. Null se nao ha objetivo. */
export function percentualAtingido(ativos: number, atingidos: number): number | null {
  const total = ativos + atingidos;
  return total === 0 ? null : Math.round((atingidos / total) * 100);
}
