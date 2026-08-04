import { describe, expect, it } from "vitest";

import { esquemaObjetivo } from "./validacao";

/**
 * A meta cruza dois campos (valor e tipo de medida), que e onde a validacao
 * costuma escorregar. O CHECK do banco cobre a mesma regra; aqui se testa a
 * mensagem que o profissional ve.
 */
describe("esquemaObjetivo — meta contra o tipo de medida", () => {
  function validar(tipoMedida: string, metaValor: string) {
    return esquemaObjetivo.safeParse({ descricao: "Objetivo", tipoMedida, metaValor });
  }

  it.each([
    ["escala_1_5", "1"],
    ["escala_1_5", "5"],
    ["escala_1_5", "3,5"],
    ["percentual", "0"],
    ["percentual", "100"],
    ["binario", "0"],
    ["binario", "1"],
  ])("aceita %s com meta %s", (tipo, meta) => {
    expect(validar(tipo, meta).success).toBe(true);
  });

  it.each([
    ["escala_1_5", "0"],
    ["escala_1_5", "6"],
    ["escala_1_5", "87"],
    ["percentual", "101"],
    ["binario", "2"],
    ["binario", "0,5"],
  ])("recusa %s com meta %s", (tipo, meta) => {
    const resultado = validar(tipo, meta);
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0].path).toEqual(["metaValor"]);
    }
  });

  it("meta em branco vira null e nao e validada contra a escala", () => {
    const resultado = validar("binario", "  ");
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.metaValor).toBeNull();
  });

  it("virgula decimal e normalizada para ponto antes de ir ao banco", () => {
    const resultado = validar("escala_1_5", "4,5");
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.metaValor).toBe("4.5");
  });
});
