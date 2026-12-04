import { describe, expect, it } from "vitest";

import { campoCsv, gerarCsv } from "./csv";

describe("csv", () => {
  it.each([
    ["simples", "simples"],
    ["a;b", '"a;b"'],
    ['diz "oi"', '"diz ""oi"""'],
    ["linha\nnova", '"linha\nnova"'],
    ["=HYPERLINK(1)", "'=HYPERLINK(1)"],
    ["-2+3", "'-2+3"],
    ["@soma", "'@soma"],
  ])("%j vira %j", (entrada, saida) => {
    expect(campoCsv(entrada)).toBe(saida);
  });

  it("numero negativo nao ganha apostrofo e nulo fica vazio", () => {
    expect(campoCsv(-5)).toBe("-5");
    expect(campoCsv(null)).toBe("");
  });

  it("comeca com BOM e separa linhas com CRLF", () => {
    expect(gerarCsv(["a", "b"], [["1", null]])).toBe("﻿a;b\r\n1;\r\n");
  });
});
