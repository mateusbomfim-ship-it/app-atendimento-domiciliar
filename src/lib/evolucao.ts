/**
 * Leitura das medicoes de objetivos: escala de cada tipo de medida, quanto ja
 * se andou ate a meta e quando um objetivo parou de avancar.
 * Compartilhado pelo painel inicial e pelo prontuario.
 */

import type { StatusObjetivo, TipoMedida } from "@/dados/objetivo";
import type { MedicaoPainel } from "@/dados/painel";

export const ESCALA: Record<TipoMedida, { min: number; max: number; passo: number; rotulo: (v: number) => string }> = {
  escala_1_5: { min: 1, max: 5, passo: 1, rotulo: (v) => String(v) },
  percentual: { min: 0, max: 100, passo: 25, rotulo: (v) => `${v}%` },
  binario: { min: 0, max: 1, passo: 1, rotulo: (v) => (v >= 1 ? "Sim" : "Não") },
};

/** Quanto da distancia ate a meta a medicao ja cobriu, de 0 a 1. Sem meta, mira o topo da escala. */
export function progressoAteMeta(tipo: TipoMedida, meta: number | null, valor: number): number {
  const { min, max } = ESCALA[tipo];
  const alvo = meta ?? max;
  if (alvo <= min) return valor >= alvo ? 1 : 0;
  return Math.min(1, Math.max(0, (valor - min) / (alvo - min)));
}

export const MEDICOES_PARA_ESTAGNACAO = 4;

/** As ultimas 4 medicoes nao subiram: a ultima nao passa da de 3 sessoes antes. */
export function semAvanco(valores: number[]): boolean {
  if (valores.length < MEDICOES_PARA_ESTAGNACAO) return false;
  return valores[valores.length - 1] <= valores[valores.length - MEDICOES_PARA_ESTAGNACAO];
}

export type ObjetivoComMedicoes = {
  id: string;
  descricao: string;
  tipoMedida: TipoMedida;
  status: StatusObjetivo;
  meta: number | null;
  pontos: { em: Date; valor: number }[];
};

/** Agrupa as linhas de medicao por paciente e objetivo, mantendo a ordem da query. */
export function agruparPorPaciente(medicoes: MedicaoPainel[]): Map<string, ObjetivoComMedicoes[]> {
  const porPaciente = new Map<string, ObjetivoComMedicoes[]>();
  for (const m of medicoes) {
    const lista = porPaciente.get(m.pacienteId) ?? [];
    let objetivo = lista.find((o) => o.id === m.objetivoId);
    if (!objetivo) {
      objetivo = {
        id: m.objetivoId,
        descricao: m.descricao,
        tipoMedida: m.tipoMedida,
        status: m.status,
        meta: m.metaValor === null ? null : Number(m.metaValor),
        pontos: [],
      };
      lista.push(objetivo);
      porPaciente.set(m.pacienteId, lista);
    }
    objetivo.pontos.push({ em: m.em, valor: Number(m.valor) });
  }
  return porPaciente;
}

/** Media do progresso dos objetivos com medicao, em %. Null se nenhum foi medido. */
export function progressoMedio(objetivos: ObjetivoComMedicoes[]): number | null {
  const medidos = objetivos.filter((o) => o.pontos.length > 0);
  if (medidos.length === 0) return null;
  const soma = medidos.reduce((s, o) => s + progressoAteMeta(o.tipoMedida, o.meta, o.pontos.at(-1)!.valor), 0);
  return Math.round((soma / medidos.length) * 100);
}
