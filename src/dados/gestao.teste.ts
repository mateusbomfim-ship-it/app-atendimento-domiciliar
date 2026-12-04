/**
 * Indicadores de gestao: os numeros de um profissional nao incluem nada do outro,
 * e as contas batem com sessoes de data e valor conhecidos.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { encerrarPool } from "./conexao";
import { executa } from "./consulta";
import * as gestao from "./gestao";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PERIODO = { de: "2026-03-01", ate: "2026-04-30" };

type Cenario = { profissionalId: string; pacienteId: string };

/** Sessao finalizada com hora local de Brasilia e duracao fixa. */
async function sessao(pacienteId: string, quandoLocal: string, minutos: number, valor: string | null) {
  await executa(
    "teste.sessao",
    `insert into sessao (paciente_id, checkin_em, checkout_em, valor)
     values ($1, ($2::timestamp at time zone '${gestao.FUSO}'),
             ($2::timestamp at time zone '${gestao.FUSO}') + make_interval(mins => $3), $4)`,
    [pacienteId, quandoLocal, minutos, valor],
  );
}

async function montar(rotulo: string): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-gestao-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });
  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: "Rua G",
  });
  return { profissionalId: profissional.id, pacienteId: paciente.id };
}

let A: Cenario;
let B: Cenario;

beforeAll(async () => {
  A = await montar("A");
  B = await montar("B");
  // Segunda 02/03 23:30 em Brasilia: em UTC ja e terca. Conta como segunda.
  await sessao(A.pacienteId, "2026-03-02 23:30", 60, "150.00");
  await sessao(A.pacienteId, "2026-04-15 09:00", 40, "200.00");
  await sessao(A.pacienteId, "2026-04-20 09:00", 50, null);
  // Fora do periodo.
  await sessao(A.pacienteId, "2026-05-01 00:30", 50, "999.00");
  await sessao(B.pacienteId, "2026-03-10 10:00", 50, "500.00");
}, 30_000);

afterAll(async () => {
  const ids = [A.profissionalId, B.profissionalId];
  await executa(
    "teste.limparSessoes",
    "delete from sessao s using paciente p where p.id = s.paciente_id and p.profissional_id = any($1)",
    [ids],
  );
  await executa("teste.limparPacientes", "delete from paciente where profissional_id = any($1)", [ids]);
  await executa("teste.limparProfissionais", "delete from profissional where id = any($1)", [ids]);
  await encerrarPool();
});

describe("gestao", () => {
  it("resume so as sessoes de A no periodo", async () => {
    const resumo = await gestao.resumoAtendimentos(A.profissionalId, PERIODO);
    expect(resumo).toEqual({
      sessoes: 3,
      pacientesAtendidos: 1,
      receita: "350.00",
      ticketMedio: "175.00",
      sessoesSemValor: 1,
      duracaoMediaMin: 50,
    });
  });

  it("separa por mes no fuso de Brasilia, com os meses do periodo", async () => {
    const meses = await gestao.porMes(A.profissionalId, PERIODO);
    expect(meses.map((m) => [m.mes.getMonth() + 1, m.sessoes, m.receita])).toEqual([
      [3, 1, "150.00"],
      [4, 2, "200.00"],
    ]);
  });

  it("conta o dia da semana local", async () => {
    const dias = await gestao.porDiaDaSemana(A.profissionalId, PERIODO);
    expect(dias.map((d) => d.sessoes)).toEqual([2, 0, 1, 0, 0, 0, 0]);
  });

  it("B nao aparece nos numeros de A", async () => {
    const pacientes = await gestao.porPaciente(A.profissionalId, PERIODO);
    expect(pacientes.map((p) => p.pacienteId)).toEqual([A.pacienteId]);

    const doB = await gestao.resumoAtendimentos(B.profissionalId, PERIODO);
    expect(doB.sessoes).toBe(1);
    expect(doB.receita).toBe("500.00");
  });

  it("carteira conta os pacientes do proprio profissional", async () => {
    const carteira = await gestao.carteira(A.profissionalId, PERIODO);
    expect(carteira.ativos).toBe(1);
    // A ultima sessao do paciente de A e de 2026-05-01, ha mais de 14 dias.
    expect(carteira.semVisita.map((p) => p.id)).toEqual([A.pacienteId]);
  });

  it("extrato traz as sessoes do mes do paciente, so para o dono", async () => {
    const extrato = await gestao.extratoDoPaciente(A.profissionalId, A.pacienteId, "2026-04");
    expect(extrato?.pacienteNome).toBe("Paciente A");
    expect(extrato?.sessoes.map((s) => [s.data, s.valor])).toEqual([
      ["15/04/2026", "200.00"],
      ["20/04/2026", null],
    ]);
    expect(extrato?.total).toBe("200.00");
    expect(extrato?.sessoesSemValor).toBe(1);

    // Virada de mes no fuso: 01/05 00:30 em Brasilia e maio, nao abril.
    const maio = await gestao.extratoDoPaciente(A.profissionalId, A.pacienteId, "2026-05");
    expect(maio?.sessoes.map((s) => s.data)).toEqual(["01/05/2026"]);

    expect(await gestao.extratoDoPaciente(B.profissionalId, A.pacienteId, "2026-04")).toBeNull();
  });
});
