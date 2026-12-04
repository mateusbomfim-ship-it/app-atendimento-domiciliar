import { describe, expect, it } from "vitest";

import { mesesComparados } from "./periodo";

describe("mesesComparados", () => {
  it("mes em andamento compara o mesmo trecho do anterior", () => {
    expect(mesesComparados("2026-12-04")).toEqual({
      atual: { de: "2026-12-01", ate: "2026-12-04" },
      anterior: { de: "2026-11-01", ate: "2026-11-04" },
      mesInteiro: false,
    });
  });

  it("mes fechado compara com o anterior inteiro", () => {
    expect(mesesComparados("2026-03-31").anterior).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(mesesComparados("2026-03-31").mesInteiro).toBe(true);
  });

  it("dia que nao existe no mes anterior vira o ultimo dia dele", () => {
    expect(mesesComparados("2026-03-30").anterior).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
  });

  it("janeiro compara com dezembro do ano anterior", () => {
    expect(mesesComparados("2026-01-15").anterior).toEqual({ de: "2025-12-01", ate: "2025-12-15" });
  });
});
