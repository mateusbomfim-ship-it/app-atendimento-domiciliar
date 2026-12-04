/**
 * CSV para o Excel em portugues: separador `;` (a virgula e o decimal), BOM
 * UTF-8 para os acentos abrirem certos, e quebra de linha CRLF.
 */

/**
 * Aspas quando o campo tem separador, aspas ou quebra. Campo que comeca com
 * = + - @ vira texto com um apostrofo na frente: sem isso o Excel o executaria
 * como formula (injecao de formula via nome digitado).
 */
export function campoCsv(valor: string | number | null): string {
  if (valor === null) return "";
  let texto = String(valor);
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function gerarCsv(cabecalho: string[], linhas: (string | number | null)[][]): string {
  return "﻿" + [cabecalho, ...linhas].map((linha) => linha.map(campoCsv).join(";")).join("\r\n") + "\r\n";
}
