import { esquemaPeriodo } from "./validacao";

// shortcut: fuso fixo do Brasil (Brasilia); se houver profissional em outro fuso, guardar o fuso no profissional.
export const FUSO = "America/Sao_Paulo";

export type Periodo = { de: string; ate: string };

/** yyyy-mm-dd de hoje no fuso dos indicadores. */
export function hoje(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: FUSO });
}

/** Dia 1 do mes, `meses` antes do mes de `data`. */
export function inicioDoMes(data: string, meses: number): string {
  const [ano, mes] = data.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1 - meses, 1)).toISOString().slice(0, 10);
}

/**
 * Periodo da query string da Gestao e das exportacoes. Invalido ou ausente vira
 * os ultimos 12 meses, para a tela e o arquivo baixado mostrarem o mesmo recorte.
 */
export function lerPeriodo(busca: { de?: string | null; ate?: string | null }): { periodo: Periodo; erro: string | null } {
  const dia = hoje();
  const padrao = { de: inicioDoMes(dia, 11), ate: dia };
  if (!busca.de && !busca.ate) return { periodo: padrao, erro: null };
  const pedido = esquemaPeriodo.safeParse({ de: busca.de ?? "", ate: busca.ate ?? "" });
  return pedido.success
    ? { periodo: pedido.data, erro: null }
    : { periodo: padrao, erro: pedido.error.issues[0].message };
}

/** "2026-12-04" -> "04/12/2026" */
export function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/**
 * O mes da data `ate` (do dia 1 ate ela) e o mesmo trecho do mes anterior.
 * Mes em andamento contra mes inteiro faria todo dia 4 parecer queda; mes
 * fechado (ate = ultimo dia) compara com o anterior inteiro.
 */
export function mesesComparados(ate: string): { atual: Periodo; anterior: Periodo; mesInteiro: boolean } {
  const [ano, mes, dia] = ate.split("-").map(Number);
  const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mesInteiro = dia === ultimoDia(ano, mes);
  const anteriorDe = inicioDoMes(ate, 1);
  const [anoAnt, mesAnt] = anteriorDe.split("-").map(Number);
  const diaAnt = mesInteiro ? ultimoDia(anoAnt, mesAnt) : Math.min(dia, ultimoDia(anoAnt, mesAnt));
  return {
    atual: { de: inicioDoMes(ate, 0), ate },
    anterior: { de: anteriorDe, ate: `${anteriorDe.slice(0, 8)}${String(diaAnt).padStart(2, "0")}` },
    mesInteiro,
  };
}
