import { describe, expect, it } from "vitest";

import { percentualAtingido, prazoVencido } from "./evolucao";

describe("prazoVencido", () => {
  const hoje = new Date(2026, 11, 4);

  it("ativo com o prazo no passado vence; no futuro, nao", () => {
    expect(prazoVencido({ status: "ativo", venceEm: new Date(2026, 11, 3) }, hoje)).toBe(true);
    expect(prazoVencido({ status: "ativo", venceEm: new Date(2026, 11, 5) }, hoje)).toBe(false);
  });

  it("atingido, suspenso ou sem prazo nunca vence", () => {
    const passado = new Date(2025, 0, 1);
    expect(prazoVencido({ status: "atingido", venceEm: passado }, hoje)).toBe(false);
    expect(prazoVencido({ status: "suspenso", venceEm: passado }, hoje)).toBe(false);
    expect(prazoVencido({ status: "ativo", venceEm: null }, hoje)).toBe(false);
  });
});

describe("percentualAtingido", () => {
  it("conta so ativos e atingidos; sem objetivo e null", () => {
    expect(percentualAtingido(3, 1)).toBe(25);
    expect(percentualAtingido(0, 0)).toBeNull();
  });
});
