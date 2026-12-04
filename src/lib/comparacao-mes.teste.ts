import { describe, expect, it } from "vitest";

import { descreverComparacao, variacaoPercentual } from "./comparacao-mes";
import { mesesComparados } from "./periodo";

describe("comparacao com o mes anterior", () => {
  it.each([
    [4, 3, 33],
    [3, 4, -25],
    [5, 5, 0],
  ])("%d contra %d e %d%%", (atual, anterior, esperado) => {
    expect(variacaoPercentual(atual, anterior)).toBe(esperado);
  });

  it("sem base quando o anterior e zero ou vazio", () => {
    expect(variacaoPercentual(4, 0)).toBeNull();
    expect(variacaoPercentual(4, null)).toBeNull();
    expect(variacaoPercentual(null, 4)).toBeNull();
  });

  it("descreve mes em andamento e mes fechado", () => {
    expect(descreverComparacao(mesesComparados("2026-12-04"))).toBe(
      "Dezembro até o dia 4, comparado ao mesmo trecho de novembro.",
    );
    expect(descreverComparacao(mesesComparados("2026-11-30"))).toBe("Novembro comparado a outubro inteiro.");
  });
});
