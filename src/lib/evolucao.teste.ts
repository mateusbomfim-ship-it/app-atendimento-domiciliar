import { describe, expect, it } from "vitest";

import { progressoAteMeta, progressoMedio, semAvanco } from "./evolucao";

describe("progressoAteMeta", () => {
  it("mede a distancia a partir do minimo da escala, nao do zero", () => {
    // escala 1-5 com meta 5: valor 3 andou metade do caminho (1 -> 5)
    expect(progressoAteMeta("escala_1_5", 5, 3)).toBe(0.5);
    expect(progressoAteMeta("percentual", 80, 40)).toBe(0.5);
  });

  it("passar da meta conta como 100%, abaixo do minimo como 0%", () => {
    expect(progressoAteMeta("percentual", 80, 95)).toBe(1);
    expect(progressoAteMeta("escala_1_5", 4, 1)).toBe(0);
  });

  it("sem meta, mira o topo da escala", () => {
    expect(progressoAteMeta("percentual", null, 25)).toBe(0.25);
  });

  it("binario e tudo ou nada", () => {
    expect(progressoAteMeta("binario", 1, 0)).toBe(0);
    expect(progressoAteMeta("binario", 1, 1)).toBe(1);
  });
});

describe("semAvanco", () => {
  it("precisa de pelo menos 4 medicoes", () => {
    expect(semAvanco([3, 3, 3])).toBe(false);
  });

  it("estagnado ou caindo nas ultimas 4", () => {
    expect(semAvanco([1, 3, 3, 2, 3])).toBe(true);
    expect(semAvanco([4, 3, 3, 2])).toBe(true);
  });

  it("oscilou mas subiu em relacao a 4 medicoes atras", () => {
    expect(semAvanco([2, 3, 2, 3])).toBe(false);
    expect(semAvanco([2, 2, 1, 3])).toBe(false);
  });
});

describe("progressoMedio", () => {
  it("ignora objetivos sem medicao e arredonda para %", () => {
    const base = { id: "x", descricao: "", status: "ativo" as const };
    expect(
      progressoMedio([
        { ...base, tipoMedida: "percentual", meta: 100, pontos: [{ em: new Date(), valor: 50 }] },
        { ...base, tipoMedida: "binario", meta: 1, pontos: [{ em: new Date(), valor: 1 }] },
        { ...base, tipoMedida: "escala_1_5", meta: 5, pontos: [] },
      ]),
    ).toBe(75);
    expect(progressoMedio([])).toBeNull();
  });
});
