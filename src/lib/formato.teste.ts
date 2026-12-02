import { describe, expect, it } from "vitest";

import { linkWhatsapp, semAcento } from "./formato";

describe("linkWhatsapp", () => {
  it("aceita celular e fixo com DDD, com ou sem 55 e mascara", () => {
    expect(linkWhatsapp("(11) 98765-4321")).toBe("https://wa.me/5511987654321");
    expect(linkWhatsapp("+55 11 98765-4321")).toBe("https://wa.me/5511987654321");
    expect(linkWhatsapp("11 3456-7890")).toBe("https://wa.me/551134567890");
  });

  it("DDD 55 (RS) nao e confundido com o codigo do pais", () => {
    expect(linkWhatsapp("(55) 99876-5432")).toBe("https://wa.me/5555998765432");
  });

  it("sem DDD, vazio ou estrangeiro nao ganha link", () => {
    expect(linkWhatsapp("98765-4321")).toBeNull();
    expect(linkWhatsapp(null)).toBeNull();
    expect(linkWhatsapp("+1 415 555 0100")).toBeNull();
  });
});

describe("semAcento", () => {
  it("tira acento, cedilha e caixa", () => {
    expect(semAcento("José Conceição ÂNGELA")).toBe("jose conceicao angela");
  });
});
