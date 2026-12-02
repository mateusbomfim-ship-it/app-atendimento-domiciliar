/**
 * Isolamento entre profissionais.
 *
 * O teste roda contra o Postgres de desenvolvimento e cria duas contas
 * descartaveis, apagadas no final.
 *
 * Cada bloco tem um CONTROLE POSITIVO junto: sem ele, uma query quebrada que
 * nunca devolvesse nada faria todas as assercoes de isolamento passarem. Provar
 * que A nao ve o de B so vale se estiver provado que A ve o proprio.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { exigirProfissional } from "@/lib/sessao-login";

// A pagina de detalhe e testada de verdade, importando o proprio arquivo de
// rota. So a sessao e simulada — nao ha requisicao HTTP para carregar cookie.
vi.mock("@/lib/sessao-login", () => ({
  exigirProfissional: vi.fn(),
  lerSessaoAtual: vi.fn(),
}));

import { consultaUma, executa } from "./consulta";
import { encerrarPool } from "./conexao";
import * as dadosObjetivo from "./objetivo";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";
import * as dadosResponsavel from "./responsavel";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Cenario = {
  profissionalId: string;
  pacienteId: string;
  responsavelId: string;
  objetivoId: string;
};

async function montarCenario(rotulo: string): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-isolamento-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });

  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente do ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: `Rua ${rotulo}, 100`,
  });

  const responsavel = await dadosResponsavel.criar(profissional.id, paciente.id, {
    nome: `Responsavel do ${rotulo}`,
    telefone: "11999990000",
    parentesco: "mae",
  });
  if (!responsavel) throw new Error("cenario invalido: responsavel nao criado");

  const objetivo = await consultaUma<{ id: string }>(
    "teste.criarObjetivo",
    `insert into objetivo (paciente_id, descricao, tipo_medida)
     values ($1, $2, 'escala_1_5') returning id`,
    [paciente.id, `Objetivo do ${rotulo}`],
  );
  if (!objetivo) throw new Error("cenario invalido: objetivo nao criado");

  return {
    profissionalId: profissional.id,
    pacienteId: paciente.id,
    responsavelId: responsavel.id,
    objetivoId: objetivo.id,
  };
}

let A: Cenario;
let B: Cenario;

beforeAll(async () => {
  A = await montarCenario("A");
  B = await montarCenario("B");
}, 30_000);

afterAll(async () => {
  // Paciente antes de profissional: a FK paciente -> profissional e RESTRICT.
  await executa("teste.limparPacientes", "delete from paciente where profissional_id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await executa("teste.limparProfissionais", "delete from profissional where id = any($1)", [
    [A.profissionalId, B.profissionalId],
  ]);
  await encerrarPool();
});

describe("paciente", () => {
  it("A le o proprio paciente (controle positivo)", async () => {
    const paciente = await dadosPaciente.buscarPorId(A.profissionalId, A.pacienteId);
    expect(paciente?.id).toBe(A.pacienteId);
  });

  it("A nao le o paciente de B pelo id direto", async () => {
    const paciente = await dadosPaciente.buscarPorId(A.profissionalId, B.pacienteId);
    expect(paciente).toBeNull();
  });

  it("a listagem de A nao inclui o paciente de B", async () => {
    const lista = await dadosPaciente.listar(A.profissionalId);
    expect(lista.map((p) => p.id)).toContain(A.pacienteId);
    expect(lista.map((p) => p.id)).not.toContain(B.pacienteId);
  });

  it("a busca por nome de A nao alcanca o paciente de B", async () => {
    const lista = await dadosPaciente.listar(A.profissionalId, { busca: "Paciente do B" });
    expect(lista).toHaveLength(0);
  });

  it("A nao atualiza o paciente de B, e o dado de B fica intacto", async () => {
    const resultado = await dadosPaciente.atualizar(A.profissionalId, B.pacienteId, {
      nome: "INVADIDO",
      dataNascimento: "2000-01-01",
      endereco: "INVADIDO",
    });
    expect(resultado).toBeNull();

    const deB = await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId);
    expect(deB?.nome).toBe("Paciente do B");
    expect(deB?.endereco).toBe("Rua B, 100");
  });

  it("autorizacao de imagem: grava a data, mantem ao salvar de novo, revoga, e A nao mexe na de B", async () => {
    const base = { nome: "Paciente do B", dataNascimento: "2015-03-10", endereco: "Rua B, 100" };

    const autorizado = await dadosPaciente.atualizar(B.profissionalId, B.pacienteId, { ...base, autorizaImagem: true });
    const data = autorizado?.consentimentoImagemEm;
    expect(data).toBeInstanceOf(Date);

    const deNovo = await dadosPaciente.atualizar(B.profissionalId, B.pacienteId, { ...base, autorizaImagem: true });
    expect(deNovo?.consentimentoImagemEm?.getTime()).toBe(data!.getTime());

    // Sem o campo, a coluna nao muda.
    const semCampo = await dadosPaciente.atualizar(B.profissionalId, B.pacienteId, base);
    expect(semCampo?.consentimentoImagemEm?.getTime()).toBe(data!.getTime());

    expect(
      await dadosPaciente.atualizar(A.profissionalId, B.pacienteId, { ...base, autorizaImagem: false }),
    ).toBeNull();
    expect((await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId))?.consentimentoImagemEm).not.toBeNull();

    const revogado = await dadosPaciente.atualizar(B.profissionalId, B.pacienteId, { ...base, autorizaImagem: false });
    expect(revogado?.consentimentoImagemEm).toBeNull();
  });

  it("A nao inativa o paciente de B", async () => {
    expect(await dadosPaciente.inativar(A.profissionalId, B.pacienteId)).toBe(false);

    const deB = await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId);
    expect(deB?.situacao).toBe("ativo");
  });

  it("B inativa e reativa o proprio paciente (controle positivo)", async () => {
    expect(await dadosPaciente.inativar(B.profissionalId, B.pacienteId)).toBe(true);
    expect((await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId))?.situacao).toBe(
      "inativo",
    );

    expect(await dadosPaciente.reativar(B.profissionalId, B.pacienteId)).toBe(true);
    expect((await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId))?.situacao).toBe(
      "ativo",
    );
  });
});

describe("responsavel (vinculo indireto, via paciente)", () => {
  it("A lista os proprios responsaveis (controle positivo)", async () => {
    const lista = await dadosResponsavel.listarPorPaciente(A.profissionalId, A.pacienteId);
    expect(lista.map((r) => r.id)).toEqual([A.responsavelId]);
  });

  it("A nao lista os responsaveis do paciente de B", async () => {
    const lista = await dadosResponsavel.listarPorPaciente(A.profissionalId, B.pacienteId);
    expect(lista).toHaveLength(0);
  });

  it("A nao cria responsavel no paciente de B", async () => {
    const criado = await dadosResponsavel.criar(A.profissionalId, B.pacienteId, {
      nome: "INVASOR",
      telefone: "11000000000",
      parentesco: "pai",
    });
    expect(criado).toBeNull();

    const deB = await dadosResponsavel.listarPorPaciente(B.profissionalId, B.pacienteId);
    expect(deB).toHaveLength(1);
  });

  it("A nao atualiza o responsavel de B", async () => {
    const resultado = await dadosResponsavel.atualizar(A.profissionalId, B.responsavelId, {
      nome: "INVADIDO",
      telefone: "11000000000",
      parentesco: "pai",
    });
    expect(resultado).toBeNull();

    const deB = await dadosResponsavel.listarPorPaciente(B.profissionalId, B.pacienteId);
    expect(deB[0].nome).toBe("Responsavel do B");
  });

  it("A nao remove o responsavel de B", async () => {
    expect(await dadosResponsavel.remover(A.profissionalId, B.responsavelId)).toBe(false);
    expect(await dadosResponsavel.listarPorPaciente(B.profissionalId, B.pacienteId)).toHaveLength(1);
  });
});

describe("objetivo (vinculo indireto, via paciente)", () => {
  it("A le os proprios objetivos (controle positivo)", async () => {
    const lista = await dadosObjetivo.listarPorPaciente(A.profissionalId, A.pacienteId);
    expect(lista.map((o) => o.id)).toEqual([A.objetivoId]);
  });

  it("A nao le os objetivos do paciente de B", async () => {
    const lista = await dadosObjetivo.listarPorPaciente(A.profissionalId, B.pacienteId);
    expect(lista).toHaveLength(0);
  });
});

describe("URL /app/pacientes/[id] acessada com o id do outro profissional", () => {
  /** notFound() sinaliza por excecao; o Next ja trocou o formato do digest uma vez. */
  function ehNotFound(erro: unknown): boolean {
    const digest = (erro as { digest?: unknown })?.digest;
    return (
      typeof digest === "string" &&
      (digest === "NEXT_NOT_FOUND" || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404"))
    );
  }

  async function abrirDetalhe(comoProfissionalId: string, idNaUrl: string) {
    vi.mocked(exigirProfissional).mockResolvedValue({
      id: comoProfissionalId,
      nome: "Profissional",
      email: "sessao@exemplo.com",
      trocarSenha: false,
    });
    const { default: PaginaPaciente } = await import("@/app/app/pacientes/[id]/page");
    return PaginaPaciente({ params: Promise.resolve({ id: idNaUrl }), searchParams: Promise.resolve({}) });
  }

  it("A abrindo o proprio paciente renderiza (controle positivo)", async () => {
    await expect(abrirDetalhe(A.profissionalId, A.pacienteId)).resolves.toBeTruthy();
  });

  it("A colando na URL o id do paciente de B recebe 404", async () => {
    const erro = await abrirDetalhe(A.profissionalId, B.pacienteId).catch((e) => e);
    expect(ehNotFound(erro)).toBe(true);
  });

  it("id que nao existe tambem da 404, indistinguivel do anterior", async () => {
    const erro = await abrirDetalhe(A.profissionalId, crypto.randomUUID()).catch((e) => e);
    expect(ehNotFound(erro)).toBe(true);
  });

  it("id que nem e uuid da 404 em vez de erro do banco", async () => {
    const erro = await abrirDetalhe(A.profissionalId, "../../etc/passwd").catch((e) => e);
    expect(ehNotFound(erro)).toBe(true);
  });
});
