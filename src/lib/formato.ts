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

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** numeric do Postgres chega como texto ("150.00"): R$ 150,00 */
export function formatarMoeda(valor: string | number): string {
  return REAIS.format(Number(valor));
}

/** Para o campo do formulario: "150.00" -> "150,00" */
export function paraCampoValor(valor: string | null): string {
  return valor === null ? "" : valor.replace(".", ",");
}

/** "2026-11" -> "novembro de 2026" */
export function mesPorExtenso(mes: string): string {
  const [ano, numero] = mes.split("-").map(Number);
  return new Date(ano, numero - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

export function calcularIdade(nascimento: Date, hoje = new Date()): number {
  let idade = hoje.getFullYear() - nascimento.getFullYear();
  const mes = hoje.getMonth() - nascimento.getMonth();
  if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) idade--;
  return idade;
}

export function diasDesde(data: Date | null): number | null {
  return data ? Math.floor((Date.now() - data.getTime()) / 86_400_000) : null;
}

export function haQuanto(dias: number | null): string {
  if (dias === null) return "Sem visita";
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return `Há ${dias} dias`;
}

/**
 * Link wa.me para um telefone digitado livre. So aceita numero brasileiro com
 * DDD (10 ou 11 digitos, com ou sem o 55); qualquer outra coisa nao ganha link,
 * para nao abrir conversa com o numero errado.
 */
export function linkWhatsapp(telefone: string | null): string | null {
  // "+" com outro codigo de pais e estrangeiro, mesmo com 11 digitos.
  if (/^\s*\+(?!\s*55)/.test(telefone ?? "")) return null;
  const digitos = (telefone ?? "").replace(/\D/g, "");
  const nacional = /^55\d{10,11}$/.test(digitos) ? digitos.slice(2) : digitos;
  return /^\d{10,11}$/.test(nacional) ? `https://wa.me/55${nacional}` : null;
}

/** Para busca sem diferenciar acento nem caixa: "jose" acha "José". */
export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
