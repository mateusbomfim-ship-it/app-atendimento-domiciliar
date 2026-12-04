import { describe, expect, it } from "vitest";

import { esquemaCadastro, esquemaObjetivo, esquemaPaciente } from "./validacao";

describe("esquemaPaciente — valor da sessão", () => {
  const base = { nome: "Ana", dataNascimento: "2015-01-01", endereco: "Rua A", autorizaImagem: "" };
  const valor = (valorSessao: string) => esquemaPaciente.safeParse({ ...base, valorSessao });

  it.each([
    ["150", "150.00"],
    ["150,5", "150.50"],
    ["150.00", "150.00"],
    [" R$ 99,90 ", "99.90"],
    ["0", "0.00"],
  ])("%j vira %j", (entrada, saida) => {
    expect(valor(entrada).data?.valorSessao).toBe(saida);
  });

  it("vazio vira null", () => {
    expect(valor("  ").data?.valorSessao).toBeNull();
  });

  it.each(["-10", "abc", "1.500,00", "150,123", "123456789"])("recusa %j", (entrada) => {
    expect(valor(entrada).success).toBe(false);
  });
});

describe("esquemaObjetivo", () => {
  it.each(["curto", "medio", "longo"])("aceita prazo %s", (prazo) => {
    expect(esquemaObjetivo.safeParse({ descricao: "Objetivo", prazo }).success).toBe(true);
  });

  it.each(["", "anual"])("recusa prazo %j", (prazo) => {
    const resultado = esquemaObjetivo.safeParse({ descricao: "Objetivo", prazo });
    expect(resultado.success).toBe(false);
    if (!resultado.success) expect(resultado.error.issues[0].path).toEqual(["prazo"]);
  });
});

describe("esquemaCadastro — especialidade", () => {
  const base = { nome: "Ana", registroConselho: "CREFITO 1", email: "ana@x.com", senha: "senha-longa-1" };

  it("Outro exige a descricao", () => {
    const r = esquemaCadastro.safeParse({ ...base, especialidade: "outro", especialidadeOutra: "  " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["especialidadeOutra"]);
  });

  it("Outro guarda a descricao limpa", () => {
    const r = esquemaCadastro.parse({ ...base, especialidade: "outro", especialidadeOutra: " Psicopedagogo " });
    expect(r.especialidadeOutra).toBe("Psicopedagogo");
  });

  it("especialidade da lista descarta o texto do campo escondido", () => {
    const r = esquemaCadastro.parse({ ...base, especialidade: "medico", especialidadeOutra: "sobrou" });
    expect(r.especialidadeOutra).toBeNull();
  });

  it("codigo fora da lista e rejeitado", () => {
    expect(esquemaCadastro.safeParse({ ...base, especialidade: "Terapia Ocupacional" }).success).toBe(false);
  });
});
