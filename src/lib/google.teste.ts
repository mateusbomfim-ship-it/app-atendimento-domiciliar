import { beforeAll, describe, expect, it } from "vitest";

import { assinarCadastroPendente, lerCadastroPendente, validarIdToken } from "./google";
import { verificarSenha } from "./senha";

const AGORA = Date.UTC(2026, 11, 2, 12);
const ESPERADO = { clientId: "cliente-teralar", nonce: "nonce-certo", agoraMs: AGORA };

function token(claims: Record<string, unknown>): string {
  const base = {
    iss: "https://accounts.google.com",
    aud: "cliente-teralar",
    exp: AGORA / 1000 + 300,
    nonce: "nonce-certo",
    sub: "1234567890",
    email: "Pessoa@Exemplo.com",
    email_verified: true,
    name: "Pessoa Teste",
  };
  const corpo = Buffer.from(JSON.stringify({ ...base, ...claims })).toString("base64url");
  return `cabecalho.${corpo}.assinatura`;
}

describe("validarIdToken", () => {
  it("aceita token valido e normaliza o e-mail (controle positivo)", () => {
    expect(validarIdToken(token({}), ESPERADO)).toEqual({
      sub: "1234567890",
      email: "pessoa@exemplo.com",
      nome: "Pessoa Teste",
    });
  });

  it.each([
    ["emissor de outro lugar", { iss: "https://outro.com" }],
    ["destinatario de outro app", { aud: "outro-cliente" }],
    ["token vencido", { exp: AGORA / 1000 - 1 }],
    ["nonce de outro fluxo", { nonce: "nonce-errado" }],
    ["e-mail nao verificado", { email_verified: false }],
    ["sem sub", { sub: "" }],
  ])("recusa %s", (_caso, claims) => {
    expect(validarIdToken(token(claims), ESPERADO)).toBeNull();
  });

  it("recusa texto que nem e JWT", () => {
    expect(validarIdToken("nao-e-jwt", ESPERADO)).toBeNull();
    expect(validarIdToken("a.!!!.c", ESPERADO)).toBeNull();
  });
});

describe("conta so com Google", () => {
  it("nenhuma senha confere quando a conta nao tem senha", async () => {
    expect(await verificarSenha(null, "qualquer-senha")).toBe(false);
  });
});

describe("cadastro pendente", () => {
  beforeAll(() => {
    process.env.SESSAO_SECRET ??= "segredo-de-teste";
  });

  const identidade = { sub: "1234567890", email: "pessoa@exemplo.com", nome: "Pessoa Teste" };

  it("le de volta o que assinou (controle positivo)", () => {
    expect(lerCadastroPendente(assinarCadastroPendente(identidade, AGORA), AGORA + 1000)).toEqual(identidade);
  });

  it("recusa cookie adulterado", () => {
    const [, assinatura] = assinarCadastroPendente(identidade, AGORA).split(".");
    const outro = Buffer.from(JSON.stringify({ ...identidade, sub: "999", exp: AGORA + 60_000 })).toString("base64url");
    expect(lerCadastroPendente(`${outro}.${assinatura}`, AGORA)).toBeNull();
  });

  it("recusa cookie vencido", () => {
    expect(lerCadastroPendente(assinarCadastroPendente(identidade, AGORA), AGORA + 11 * 60 * 1000)).toBeNull();
  });

  it("recusa cookie ausente ou sem assinatura", () => {
    expect(lerCadastroPendente(undefined, AGORA)).toBeNull();
    expect(lerCadastroPendente("so-conteudo", AGORA)).toBeNull();
  });
});
