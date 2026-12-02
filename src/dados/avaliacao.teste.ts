/**
 * Avaliacao inicial: isolamento entre profissionais, ciclo rascunho -> concluida
 * e a garantia do banco de que avaliacao concluida nao sai vazia.
 *
 * Como em paciente.teste.ts, cada bloco tem controle positivo: provar que A nao
 * alcanca o de B so vale se estiver provado que A alcanca o proprio.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { encerrarPool } from "./conexao";
import { ErroBanco, executa } from "./consulta";
import * as dadosAvaliacao from "./avaliacao";
import * as dadosObjetivo from "./objetivo";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";
import { paraCampoData } from "@/lib/formato";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const CONTEUDO = {
  realizadaEm: "2026-07-15",
  demanda: "Dificuldade nas atividades de vida diaria",
  historico: "Historico relevante",
  observacaoClinica: "Observacao clinica",
  hipotese: "Hipotese terapeutica",
};

type Cenario = { profissionalId: string; pacienteId: string };

async function montarCenario(rotulo: string): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-avaliacao-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });

  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente do ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: `Rua ${rotulo}, 100`,
  });

  return { profissionalId: profissional.id, pacienteId: paciente.id };
}

let A: Cenario;
let B: Cenario;

beforeAll(async () => {
  A = await montarCenario("A");
  B = await montarCenario("B");
}, 30_000);

afterAll(async () => {
  await executa("teste.limparPacientes", "delete from paciente where profissional_id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await executa("teste.limparProfissionais", "delete from profissional where id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await encerrarPool();
});

describe("rascunho", () => {
  it("salva com campos vazios — rascunho nao exige conteudo", async () => {
    const salva = await dadosAvaliacao.salvarRascunho(A.profissionalId, A.pacienteId, {
      realizadaEm: "2026-07-15",
      demanda: "",
      historico: "",
      observacaoClinica: "",
      hipotese: "",
    });
    expect(salva).not.toBeNull();
    expect(salva?.concluidaEm).toBeNull();
  });

  /**
   * Regressao: `realizada_em` era timestamptz. Gravar '2026-07-15' virava
   * meia-noite UTC, que no Brasil (UTC-3) e 21h do dia 14 — a data voltava um
   * dia antes. A coluna passou a ser `date`, que nao tem fuso.
   */
  it("a data de realizacao volta exatamente como foi digitada", async () => {
    await dadosAvaliacao.salvarRascunho(A.profissionalId, A.pacienteId, {
      ...CONTEUDO,
      realizadaEm: "2026-07-15",
    });

    const lida = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);
    expect(paraCampoData(lida!.realizadaEm)).toBe("2026-07-15");
  });

  it("salvar de novo atualiza a mesma linha, nao cria uma segunda", async () => {
    const primeira = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);

    await dadosAvaliacao.salvarRascunho(A.profissionalId, A.pacienteId, CONTEUDO);
    const segunda = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);

    expect(segunda?.id).toBe(primeira?.id);
    expect(segunda?.demanda).toBe(CONTEUDO.demanda);
  });

  it("A nao salva rascunho no paciente de B", async () => {
    const resultado = await dadosAvaliacao.salvarRascunho(A.profissionalId, B.pacienteId, {
      ...CONTEUDO,
      demanda: "INVADIDO",
    });
    expect(resultado).toBeNull();
    expect(await dadosAvaliacao.buscarPorPaciente(B.profissionalId, B.pacienteId)).toBeNull();
  });

  it("A nao le a avaliacao do paciente de B", async () => {
    await dadosAvaliacao.salvarRascunho(B.profissionalId, B.pacienteId, CONTEUDO);

    expect(await dadosAvaliacao.buscarPorPaciente(B.profissionalId, B.pacienteId)).not.toBeNull();
    expect(await dadosAvaliacao.buscarPorPaciente(A.profissionalId, B.pacienteId)).toBeNull();
  });
});

describe("conclusao", () => {
  it("A nao conclui a avaliacao do paciente de B", async () => {
    expect(
      await dadosAvaliacao.concluir(A.profissionalId, B.pacienteId, CONTEUDO),
    ).toBeNull();

    const deB = await dadosAvaliacao.buscarPorPaciente(B.profissionalId, B.pacienteId);
    expect(deB?.concluidaEm).toBeNull();
  });

  it("A conclui a propria avaliacao (controle positivo)", async () => {
    const concluida = await dadosAvaliacao.concluir(A.profissionalId, A.pacienteId, CONTEUDO);
    expect(concluida?.concluidaEm).toBeInstanceOf(Date);
  });

  it("o banco recusa concluir com secao vazia, mesmo passando pelo Zod", async () => {
    await dadosAvaliacao.reabrir(A.profissionalId, A.pacienteId);

    const tentativa = dadosAvaliacao.concluir(A.profissionalId, A.pacienteId, {
      ...CONTEUDO,
      hipotese: "   ",
    });

    await expect(tentativa).rejects.toBeInstanceOf(ErroBanco);
    await expect(tentativa).rejects.toMatchObject({
      codigo: "23514",
      constraint: "avaliacao_conteudo_ao_concluir",
    });

    await dadosAvaliacao.concluir(A.profissionalId, A.pacienteId, CONTEUDO);
  });

  it("autossave atrasado nao sobrescreve avaliacao ja concluida", async () => {
    const antes = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);
    expect(antes?.concluidaEm).not.toBeNull();

    const resultado = await dadosAvaliacao.salvarRascunho(A.profissionalId, A.pacienteId, {
      ...CONTEUDO,
      demanda: "TEXTO ATRASADO",
    });

    expect(resultado).toBeNull();
    const depois = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);
    expect(depois?.demanda).toBe(CONTEUDO.demanda);
    expect(depois?.concluidaEm).not.toBeNull();
  });

  it("A nao reabre a avaliacao do paciente de B", async () => {
    await dadosAvaliacao.concluir(B.profissionalId, B.pacienteId, CONTEUDO);

    expect(await dadosAvaliacao.reabrir(A.profissionalId, B.pacienteId)).toBe(false);
    expect(
      (await dadosAvaliacao.buscarPorPaciente(B.profissionalId, B.pacienteId))?.concluidaEm,
    ).not.toBeNull();
  });
});

describe("objetivos criados a partir da avaliacao", () => {
  it("o objetivo guarda o avaliacao_id da avaliacao do proprio paciente", async () => {
    const avaliacao = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);

    const objetivo = await dadosObjetivo.criar(A.profissionalId, A.pacienteId, {
      descricao: "Vestir-se com autonomia",
      tipoMedida: "escala_1_5",
      metaValor: "4.00",
    });

    expect(objetivo?.avaliacaoId).toBe(avaliacao?.id);
    expect(objetivo?.metaValor).toBe("4.00");
  });

  it("a ordem e calculada no banco e nao se repete", async () => {
    const segundo = await dadosObjetivo.criar(A.profissionalId, A.pacienteId, {
      descricao: "Escovar os dentes sozinho",
      tipoMedida: "binario",
      metaValor: null,
    });

    const lista = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    const ordens = lista.map((o) => o.ordem);

    expect(segundo?.ordem).toBe(Math.max(...ordens));
    expect(new Set(ordens).size).toBe(ordens.length);
  });

  it("A nao cria objetivo no paciente de B", async () => {
    const criado = await dadosObjetivo.criar(A.profissionalId, B.pacienteId, {
      descricao: "INVASOR",
      tipoMedida: "percentual",
      metaValor: null,
    });

    expect(criado).toBeNull();
    expect(await dadosObjetivo.listarPorPaciente(B.profissionalId, B.pacienteId)).toHaveLength(0);
  });

  it("o objetivo de B nunca recebe o avaliacao_id da avaliacao de A", async () => {
    const avaliacaoDeA = await dadosAvaliacao.buscarPorPaciente(A.profissionalId, A.pacienteId);

    const objetivoDeB = await dadosObjetivo.criar(B.profissionalId, B.pacienteId, {
      descricao: "Objetivo do B",
      tipoMedida: "escala_1_5",
      metaValor: null,
    });

    const avaliacaoDeB = await dadosAvaliacao.buscarPorPaciente(B.profissionalId, B.pacienteId);
    expect(objetivoDeB?.avaliacaoId).toBe(avaliacaoDeB?.id);
    expect(objetivoDeB?.avaliacaoId).not.toBe(avaliacaoDeA?.id);
  });
});
