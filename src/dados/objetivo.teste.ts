/**
 * Objetivos: isolamento entre profissionais, limite de ativos, reordenacao,
 * transicao de status e o vencimento do prazo.
 *
 * Cada bloco tem controle positivo: provar que A nao alcanca o de B so vale se
 * estiver provado que A alcanca o proprio.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { encerrarPool } from "./conexao";
import { executa } from "./consulta";
import { MAX_OBJETIVOS_ATIVOS } from "@/lib/validacao";

import * as dadosObjetivo from "./objetivo";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Cenario = { profissionalId: string; pacienteId: string };

async function montarCenario(rotulo: string): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-objetivo-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });

  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente do ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: `Rua ${rotulo}, 100`,
  });

  return { profissionalId: profissional.id, pacienteId: paciente.id };
}

function novoObjetivo(descricao: string) {
  return { descricao, prazo: "curto" as const };
}

async function ativosDe(c: Cenario) {
  return (await dadosObjetivo.listarPorPaciente(c.profissionalId, c.pacienteId)).filter((o) => o.status === "ativo");
}

/** Mesmo calculo de VENCE_EM, feito a mao: dia local + meses. */
function maisMeses(data: Date, meses: number): string {
  const d = new Date(data.getFullYear(), data.getMonth() + meses, data.getDate());
  return d.toDateString();
}

let A: Cenario;
let B: Cenario;

beforeAll(async () => {
  A = await montarCenario("A");
  B = await montarCenario("B");
}, 30_000);

afterAll(async () => {
  // Sessao antes de paciente: `registro.objetivo_id` e RESTRICT.
  await executa(
    "teste.limparSessoes",
    `delete from sessao s using paciente p
      where p.id = s.paciente_id and p.profissional_id = any($1)`,
    [[A.profissionalId, B.profissionalId]],
  );
  await executa("teste.limparPacientes", "delete from paciente where profissional_id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await executa("teste.limparProfissionais", "delete from profissional where id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await encerrarPool();
});

describe("limite de objetivos ativos", () => {
  it(`aceita ate ${MAX_OBJETIVOS_ATIVOS} e recusa o seguinte`, async () => {
    for (let i = 1; i <= MAX_OBJETIVOS_ATIVOS; i++) {
      const criado = await dadosObjetivo.criar(
        A.profissionalId,
        A.pacienteId,
        novoObjetivo(`Objetivo ${i}`),
      );
      expect(criado, `objetivo ${i} deveria ter sido criado`).not.toBeNull();
    }

    const excedente = await dadosObjetivo.criar(
      A.profissionalId,
      A.pacienteId,
      novoObjetivo("Um a mais"),
    );
    expect(excedente).toBeNull();
    expect(await dadosObjetivo.contarAtivos(A.profissionalId, A.pacienteId)).toBe(
      MAX_OBJETIVOS_ATIVOS,
    );
  });

  it("suspender abre vaga e permite criar de novo", async () => {
    const lista = await ativosDe(A);

    await dadosObjetivo.alterarStatus(A.profissionalId, lista[0].id, "suspenso");
    expect(await dadosObjetivo.contarAtivos(A.profissionalId, A.pacienteId)).toBe(
      MAX_OBJETIVOS_ATIVOS - 1,
    );

    const novo = await dadosObjetivo.criar(
      A.profissionalId,
      A.pacienteId,
      novoObjetivo("Entrou na vaga"),
    );
    expect(novo).not.toBeNull();
  });

  /**
   * O caminho que se esquece: com a cota cheia, reativar um suspenso furaria o
   * limite por uma porta que ninguem olha.
   */
  it("reativar um suspenso com a cota cheia e recusado", async () => {
    const todos = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    const suspenso = todos.find((objetivo) => objetivo.status === "suspenso");
    expect(suspenso, "o cenario precisa de um objetivo suspenso").toBeDefined();
    expect(await dadosObjetivo.contarAtivos(A.profissionalId, A.pacienteId)).toBe(
      MAX_OBJETIVOS_ATIVOS,
    );

    const reativado = await dadosObjetivo.alterarStatus(A.profissionalId, suspenso!.id, "ativo");

    expect(reativado).toBeNull();
    expect(
      (await dadosObjetivo.buscarPorId(A.profissionalId, suspenso!.id))?.status,
    ).toBe("suspenso");
  });
});

describe("limite de objetivos ativos sob concorrencia", () => {
  it(`criacoes simultaneas nao passam de ${MAX_OBJETIVOS_ATIVOS}`, async () => {
    const paciente = await dadosPaciente.criar(B.profissionalId, {
      nome: "Paciente objetivos simultaneos",
      dataNascimento: "2016-01-01",
      endereco: "Rua O, 1",
    });

    const criados = await Promise.all(
      Array.from({ length: MAX_OBJETIVOS_ATIVOS + 4 }, (_, i) =>
        dadosObjetivo.criar(B.profissionalId, paciente.id, novoObjetivo(`Simultaneo ${i}`)),
      ),
    );

    expect(criados.filter(Boolean)).toHaveLength(MAX_OBJETIVOS_ATIVOS);
    expect(await dadosObjetivo.contarAtivos(B.profissionalId, paciente.id)).toBe(
      MAX_OBJETIVOS_ATIVOS,
    );
  });
});

describe("prazo e vencimento", () => {
  it("sem avaliacao, vence a partir da criacao; trocar o prazo recalcula", async () => {
    const paciente = await dadosPaciente.criar(B.profissionalId, {
      nome: "Paciente prazo sem avaliacao",
      dataNascimento: "2016-01-01",
      endereco: "Rua P, 1",
    });
    const criado = await dadosObjetivo.criar(B.profissionalId, paciente.id, { descricao: "Medio", prazo: "medio" });
    expect(criado?.prazo).toBe("medio");
    expect(criado?.venceEm?.toDateString()).toBe(maisMeses(criado!.criadoEm, 6));

    const longo = await dadosObjetivo.atualizar(B.profissionalId, criado!.id, { descricao: "Longo", prazo: "longo" });
    expect(longo?.venceEm?.toDateString()).toBe(maisMeses(criado!.criadoEm, 12));
  });

  it("com avaliacao, vence a partir da data da avaliacao", async () => {
    const paciente = await dadosPaciente.criar(B.profissionalId, {
      nome: "Paciente prazo com avaliacao",
      dataNascimento: "2016-01-01",
      endereco: "Rua P, 2",
    });
    await executa(
      "teste.avaliacao",
      `insert into avaliacao (paciente_id, realizada_em, demanda, historico, observacao_clinica, hipotese)
       values ($1, '2026-01-15', '', '', '', '')`,
      [paciente.id],
    );
    const criado = await dadosObjetivo.criar(B.profissionalId, paciente.id, novoObjetivo("Curto"));
    expect(criado?.venceEm?.toDateString()).toBe(new Date(2026, 3, 15).toDateString());
  });
});

describe("status", () => {
  it("marcar como atingido preenche atingido_em, e sair de atingido limpa", async () => {
    const alvo = (await ativosDe(A))[0];

    const atingido = await dadosObjetivo.alterarStatus(A.profissionalId, alvo.id, "atingido");
    expect(atingido?.status).toBe("atingido");
    expect(atingido?.atingidoEm).toBeInstanceOf(Date);

    const devolta = await dadosObjetivo.alterarStatus(A.profissionalId, alvo.id, "ativo");
    expect(devolta?.status).toBe("ativo");
    expect(devolta?.atingidoEm).toBeNull();
  });

  it("atingido some dos ativos do painel mas continua no historico", async () => {
    const alvo = (await ativosDe(A))[0];

    await dadosObjetivo.alterarStatus(A.profissionalId, alvo.id, "atingido");

    const ativosDepois = await dadosObjetivo.listarAtivosDoProfissional(A.profissionalId);
    const historico = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);

    expect(ativosDepois.map((o) => o.id)).not.toContain(alvo.id);
    expect(historico.map((o) => o.id)).toContain(alvo.id);
    expect(ativosDepois.length).toBeGreaterThan(0);
    expect(ativosDepois.every((o) => o.status === "ativo")).toBe(true);
  });

  it("A nao muda o status de objetivo do paciente de B", async () => {
    const doB = await dadosObjetivo.criar(
      B.profissionalId,
      B.pacienteId,
      novoObjetivo("Objetivo do B"),
    );

    expect(await dadosObjetivo.alterarStatus(A.profissionalId, doB!.id, "suspenso")).toBeNull();
    expect((await dadosObjetivo.buscarPorId(B.profissionalId, doB!.id))?.status).toBe("ativo");
  });
});

describe("reordenacao", () => {
  it("grava a ordem enviada (controle positivo)", async () => {
    const antes = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    const invertida = [...antes].reverse().map((objetivo) => objetivo.id);

    const linhas = await dadosObjetivo.reordenar(A.profissionalId, A.pacienteId, invertida);
    expect(linhas).toBe(invertida.length);

    const depois = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    expect(depois.map((objetivo) => objetivo.id)).toEqual(invertida);
  });

  it("A nao reordena os objetivos do paciente de B", async () => {
    const deB = await dadosObjetivo.listarPorPaciente(B.profissionalId, B.pacienteId);
    const ids = deB.map((objetivo) => objetivo.id);

    expect(await dadosObjetivo.reordenar(A.profissionalId, B.pacienteId, ids)).toBe(0);
  });

  /** Id de outro paciente no meio do array nao pode ser arrastado junto. */
  it("id alheio no array de reordenacao e ignorado", async () => {
    const deA = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    const deB = await dadosObjetivo.listarPorPaciente(B.profissionalId, B.pacienteId);

    const ordemDeB = deB.map((o) => ({ id: o.id, ordem: o.ordem }));
    const misturado = [deB[0].id, ...deA.map((o) => o.id)];

    const linhas = await dadosObjetivo.reordenar(A.profissionalId, A.pacienteId, misturado);
    expect(linhas).toBe(deA.length);

    const deBDepois = await dadosObjetivo.listarPorPaciente(B.profissionalId, B.pacienteId);
    expect(deBDepois.map((o) => ({ id: o.id, ordem: o.ordem }))).toEqual(ordemDeB);
  });
});

describe("leitura e escrita cruzadas", () => {
  it("A nao le nem edita objetivo do paciente de B", async () => {
    const deB = await dadosObjetivo.listarPorPaciente(B.profissionalId, B.pacienteId);
    const alvo = deB[0];

    expect(await dadosObjetivo.buscarPorId(A.profissionalId, alvo.id)).toBeNull();
    expect(await dadosObjetivo.listarPorPaciente(A.profissionalId, B.pacienteId)).toHaveLength(0);
    const doPainelDeA = await dadosObjetivo.listarAtivosDoProfissional(A.profissionalId);
    expect(doPainelDeA.some((o) => o.pacienteId === B.pacienteId)).toBe(false);

    const editado = await dadosObjetivo.atualizar(A.profissionalId, alvo.id, { descricao: "INVADIDO", prazo: "longo" });
    expect(editado).toBeNull();
    expect((await dadosObjetivo.buscarPorId(B.profissionalId, alvo.id))?.descricao).toBe(
      alvo.descricao,
    );
  });
});
