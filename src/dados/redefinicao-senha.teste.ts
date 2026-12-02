/**
 * "Esqueci a senha": o link vale uma vez, expira, so o mais novo vale, e usar
 * o link troca a senha e derruba as sessoes abertas.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { encerrarPool } from "./conexao";
import { consultaUma, executa } from "./consulta";
import * as dadosProfissional from "./profissional";
import * as dadosRedefinicao from "./redefinicao-senha";
import * as dadosSessaoLogin from "./sessao-login";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const DAQUI_30_MIN = () => new Date(Date.now() + 30 * 60 * 1000);

let profissionalId: string;
let email: string;

beforeAll(async () => {
  email = `teste-redefinicao-${SUFIXO}@exemplo.com`;
  const profissional = await dadosProfissional.criar({
    nome: "Profissional redefinicao",
    registroConselho: "CREFITO-R",
    especialidade: "terapeuta_ocupacional",
    email,
    senhaHash: "hash-antigo",
  });
  profissionalId = profissional.id;
});

afterAll(async () => {
  // Cascade leva redefinicao_senha e sessao_login junto.
  await executa("teste.limparProfissional", "delete from profissional where id = $1", [
    profissionalId,
  ]);
  await encerrarPool();
});

function contarSessoes(): Promise<number> {
  return consultaUma<{ total: string }>(
    "teste.contarSessoes",
    "select count(*)::text as total from sessao_login where profissional_id = $1",
    [profissionalId],
  ).then((linha) => Number(linha?.total ?? 0));
}

describe("redefinicao de senha", () => {
  it("o link troca a senha, tira a troca obrigatoria e derruba as sessoes", async () => {
    await executa("teste.marcarTroca", "update profissional set trocar_senha = true where id = $1", [
      profissionalId,
    ]);
    await dadosSessaoLogin.criar(profissionalId, `sessao-${SUFIXO}`, DAQUI_30_MIN());
    await dadosRedefinicao.criar(profissionalId, `token-1-${SUFIXO}`, DAQUI_30_MIN());

    expect(await dadosRedefinicao.estaValido(`token-1-${SUFIXO}`)).toBe(true);
    expect(await dadosRedefinicao.redefinir(`token-1-${SUFIXO}`, "hash-novo")).toBe(true);

    const conta = await dadosProfissional.buscarPorEmail(email);
    expect(conta?.senhaHash).toBe("hash-novo");
    const sessao = await consultaUma<{ trocarSenha: boolean }>(
      "teste.lerTroca",
      `select trocar_senha as "trocarSenha" from profissional where id = $1`,
      [profissionalId],
    );
    expect(sessao?.trocarSenha).toBe(false);
    expect(await contarSessoes()).toBe(0);
  });

  it("o mesmo link nao funciona duas vezes", async () => {
    expect(await dadosRedefinicao.estaValido(`token-1-${SUFIXO}`)).toBe(false);
    expect(await dadosRedefinicao.redefinir(`token-1-${SUFIXO}`, "hash-outro")).toBe(false);
    expect((await dadosProfissional.buscarPorEmail(email))?.senhaHash).toBe("hash-novo");
  });

  it("link expirado nao funciona", async () => {
    await dadosRedefinicao.criar(profissionalId, `token-2-${SUFIXO}`, new Date(Date.now() - 1000));

    expect(await dadosRedefinicao.estaValido(`token-2-${SUFIXO}`)).toBe(false);
    expect(await dadosRedefinicao.redefinir(`token-2-${SUFIXO}`, "hash-outro")).toBe(false);
  });

  it("pedir de novo invalida o link anterior", async () => {
    await dadosRedefinicao.criar(profissionalId, `token-3-${SUFIXO}`, DAQUI_30_MIN());
    await dadosRedefinicao.criar(profissionalId, `token-4-${SUFIXO}`, DAQUI_30_MIN());

    expect(await dadosRedefinicao.estaValido(`token-3-${SUFIXO}`)).toBe(false);
    expect(await dadosRedefinicao.estaValido(`token-4-${SUFIXO}`)).toBe(true);
  });

  it("conta desativada nao redefine", async () => {
    await executa("teste.desativar", "update profissional set ativo = false where id = $1", [
      profissionalId,
    ]);

    expect(await dadosRedefinicao.redefinir(`token-4-${SUFIXO}`, "hash-outro")).toBe(false);
    expect((await dadosProfissional.buscarPorEmail(email))?.senhaHash).toBe("hash-novo");
  });
});
