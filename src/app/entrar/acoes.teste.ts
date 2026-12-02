/**
 * Rate limit do login (regra 8) contra pedidos simultaneos.
 *
 * Banco e Argon2 sao simulados: o que se testa e a ordem entre verificar o
 * limite e contar a tentativa, nao a senha.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import * as dadosProfissional from "@/dados/profissional";

import { entrar } from "./acoes";

vi.mock("@/dados/profissional", () => ({ buscarPorEmail: vi.fn() }));
vi.mock("@/lib/senha", () => ({
  // Simula os ~50ms do Argon2: e nessa espera que os pedidos se sobrepoem.
  gastarTempoDeVerificacao: () => new Promise((fim) => setTimeout(fim, 50)),
  verificarSenha: vi.fn(),
}));
vi.mock("@/lib/sessao-login", () => ({ criarSessao: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

function formulario(email: string): FormData {
  const dados = new FormData();
  dados.set("email", email);
  dados.set("senha", "senha-qualquer");
  return dados;
}

beforeEach(() => {
  vi.mocked(dadosProfissional.buscarPorEmail).mockReset().mockResolvedValue(null);
});

describe("limite de tentativas no login", () => {
  it("10 pedidos simultâneos: só 5 chegam a verificar a senha", async () => {
    const email = `ataque-${Date.now()}@exemplo.com`;

    const respostas = await Promise.all(
      Array.from({ length: 10 }, () => entrar({}, formulario(email))),
    );

    expect(dadosProfissional.buscarPorEmail).toHaveBeenCalledTimes(5);
    const bloqueadas = respostas.filter((r) => r.erroGeral?.startsWith("muitas tentativas"));
    expect(bloqueadas).toHaveLength(5);
  });
});
