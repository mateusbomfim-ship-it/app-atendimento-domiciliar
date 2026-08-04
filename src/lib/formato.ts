/**
 * Formatacao de `date` do Postgres.
 *
 * O driver converte a coluna `date` para meia-noite no fuso LOCAL do servidor.
 * `2015-01-01` vira `2015-01-01T03:00:00Z` no horario de Brasilia. Por isso
 * `toISOString()` esta proibido nestas datas: em qualquer fuso a leste de
 * Greenwich ele devolve o dia anterior.
 *
 * As duas funcoes abaixo leem as partes LOCAIS da data, que sao exatamente as
 * que o driver montou. Toda exibicao de `data_nascimento` passa por aqui.
 */

function partes(data: Date): { ano: string; mes: string; dia: string } {
  return {
    ano: String(data.getFullYear()).padStart(4, "0"),
    mes: String(data.getMonth() + 1).padStart(2, "0"),
    dia: String(data.getDate()).padStart(2, "0"),
  };
}

/** Para exibir: 01/01/2015 */
export function formatarData(data: Date): string {
  const { ano, mes, dia } = partes(data);
  return `${dia}/${mes}/${ano}`;
}

/** Para o value de <input type="date">: 2015-01-01 */
export function paraCampoData(data: Date): string {
  const { ano, mes, dia } = partes(data);
  return `${ano}-${mes}-${dia}`;
}

export function calcularIdade(nascimento: Date, hoje = new Date()): number {
  let idade = hoje.getFullYear() - nascimento.getFullYear();
  const mes = hoje.getMonth() - nascimento.getMonth();
  if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) idade--;
  return idade;
}
