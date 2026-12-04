/**
 * Sessao terapeutica: check-in, fotos, assinatura e check-out.
 *
 * O foco aqui sao as regras que atravessam tabelas e que um WHERE esquecido
 * violaria em silencio — anexar foto sem consentimento de imagem, assinar com
 * o responsavel errado.
 *
 * Cada bloco tem controle positivo.
 */

import { createHash } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { paraCampoData } from "@/lib/formato";

import * as dadosArquivo from "./arquivo";
import * as dadosAssinatura from "./assinatura-sessao";
import { encerrarPool } from "./conexao";
import { consultaUma, executa } from "./consulta";
import * as dadosFoto from "./foto-sessao";
import { MAX_FOTOS_POR_SESSAO } from "./foto-sessao";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";
import * as dadosResponsavel from "./responsavel";
import * as dadosSessao from "./sessao";

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * 64 hex, o formato que o CHECK das tabelas de arquivo exige.
 *
 * O sufixo da execucao entra no hash porque `caminho_arquivo` tem indice unico:
 * se uma rodada anterior deixar residuo no banco, valores fixos colidiriam e o
 * teste falharia por um motivo que nao tem nada a ver com o que ele verifica.
 */
function caminhoFalso(semente: string): string {
  return createHash("sha256").update(`${SUFIXO}:${semente}`).digest("hex");
}

type Cenario = {
  profissionalId: string;
  pacienteId: string;
  responsavelId: string;
};

async function montarCenario(rotulo: string, comConsentimentoImagem: boolean): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-sessao-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });

  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente do ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: `Rua ${rotulo}, 100`,
  });

  if (comConsentimentoImagem) {
    await executa(
      "teste.consentimentoImagem",
      "update paciente set consentimento_imagem_em = now() where id = $1",
      [paciente.id],
    );
  }

  const responsavel = await dadosResponsavel.criar(profissional.id, paciente.id, {
    nome: `Responsavel do ${rotulo}`,
    telefone: "11999990000",
    parentesco: "mae",
  });

  return {
    profissionalId: profissional.id,
    pacienteId: paciente.id,
    responsavelId: responsavel!.id,
  };
}

let A: Cenario;
let B: Cenario;

beforeAll(async () => {
  A = await montarCenario("A", true);
  B = await montarCenario("B", false);
}, 30_000);

afterAll(async () => {
  /**
   * A ordem aqui nao e detalhe. Apagar o paciente cascateia para `responsavel` e
   * `objetivo`, mas `assinatura_sessao.responsavel_id` e `registro.objetivo_id`
   * sao RESTRICT — o banco recusa enquanto a assinatura e a medicao existirem.
   *
   * Apagar `sessao` primeiro resolve: o cascade dela leva registro, foto e
   * assinatura, liberando o caminho. O fluxo de exclusao fisica de paciente
   * (regra 12) vai precisar exatamente desta ordem.
   */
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

describe("check-in", () => {
  it("abre a sessao com checkin_em preenchido e checkout vazio", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    expect(sessao?.checkinEm).toBeInstanceOf(Date);
    expect(sessao?.checkoutEm).toBeNull();
  });

  it("guarda o valor vigente no check-in, que nao muda com o preco do paciente", async () => {
    const dados = { nome: "Paciente valor", dataNascimento: "2015-01-01", endereco: "Rua V" };
    const paciente = await dadosPaciente.criar(A.profissionalId, { ...dados, valorSessao: "150.00" });
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id);
    await dadosPaciente.atualizar(A.profissionalId, paciente.id, { ...dados, valorSessao: "200.00" });

    const linha = await consultaUma<{ valor: string }>("teste.valor", "select valor from sessao where id = $1", [
      sessao!.id,
    ]);
    expect(linha?.valor).toBe("150.00");
  });

  /** Recarregar a pagina no meio do atendimento nao pode gerar sessao orfa. */
  it("chamar de novo retoma a mesma sessao em vez de criar outra", async () => {
    const primeira = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const segunda = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);

    expect(segunda?.id).toBe(primeira?.id);
    expect(await dadosSessao.listarPorPaciente(A.profissionalId, A.pacienteId)).toHaveLength(1);
  });

  /** Dois aparelhos tocando "iniciar" ao mesmo tempo. */
  it("check-ins simultaneos abrem uma sessao so", async () => {
    // A corrida depende de tempo; tres rodadas de 10 tornam a falha do codigo
    // sem trava praticamente certa, em vez de ocasional.
    for (let rodada = 0; rodada < 3; rodada++) {
      const paciente = await dadosPaciente.criar(A.profissionalId, {
        nome: `Paciente concorrencia ${rodada}`,
        dataNascimento: "2016-01-01",
        endereco: "Rua C, 1",
      });

      // Aquece o pool: com uma conexao so, a primeira chamada termina antes de
      // as outras conseguirem conexao, e a corrida nao acontece no teste.
      await Promise.all(
        Array.from({ length: 10 }, () => executa("teste.aquecerPool", "select pg_sleep(0.05)")),
      );

      const sessoes = await Promise.all(
        Array.from({ length: 10 }, () =>
          dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id),
        ),
      );

      expect(new Set(sessoes.map((sessao) => sessao?.id)).size).toBe(1);
      expect(await dadosSessao.listarPorPaciente(A.profissionalId, paciente.id)).toHaveLength(1);
    }
  });

  it("A nao abre sessao no paciente de B", async () => {
    expect(await dadosSessao.iniciarOuRetomar(A.profissionalId, B.pacienteId)).toBeNull();
    expect(await dadosSessao.listarPorPaciente(B.profissionalId, B.pacienteId)).toHaveLength(0);
  });
});

describe("fotos", () => {
  it("A anexa foto porque o paciente tem consentimento de imagem", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const foto = await dadosFoto.criar(A.profissionalId, sessao!.id, {
      caminhoArquivo: caminhoFalso("a"),
      nomeOriginal: "IMG_0001.jpg",
      tamanhoBytes: 1234,
      mime: "image/jpeg",
    });
    expect(foto).not.toBeNull();
  });

  /** Regra 9: sem consentimento de imagem, o banco recusa — nao so a tela. */
  it("paciente sem consentimento de imagem nao aceita foto", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(B.profissionalId, B.pacienteId);
    const foto = await dadosFoto.criar(B.profissionalId, sessao!.id, {
      caminhoArquivo: caminhoFalso("b"),
      nomeOriginal: "IMG_0002.jpg",
      tamanhoBytes: 1234,
      mime: "image/jpeg",
    });
    expect(foto).toBeNull();
    expect(await dadosFoto.listarPorSessao(B.profissionalId, sessao!.id)).toHaveLength(0);
  });

  it(`recusa a ${MAX_FOTOS_POR_SESSAO + 1}a foto da sessao`, async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const existentes = await dadosFoto.listarPorSessao(A.profissionalId, sessao!.id);

    for (let i = existentes.length; i < MAX_FOTOS_POR_SESSAO; i++) {
      const foto = await dadosFoto.criar(A.profissionalId, sessao!.id, {
        caminhoArquivo: caminhoFalso(String(i)),
        nomeOriginal: `IMG_${i}.jpg`,
        tamanhoBytes: 1000,
        mime: "image/jpeg",
      });
      expect(foto, `foto ${i} deveria ter sido aceita`).not.toBeNull();
    }

    const excedente = await dadosFoto.criar(A.profissionalId, sessao!.id, {
      caminhoArquivo: caminhoFalso("f"),
      nomeOriginal: "demais.jpg",
      tamanhoBytes: 1000,
      mime: "image/jpeg",
    });
    expect(excedente).toBeNull();
    expect(await dadosFoto.listarPorSessao(A.profissionalId, sessao!.id)).toHaveLength(
      MAX_FOTOS_POR_SESSAO,
    );
  });

  it(`envios simultaneos nao passam de ${MAX_FOTOS_POR_SESSAO} fotos`, async () => {
    const paciente = await dadosPaciente.criar(A.profissionalId, {
      nome: "Paciente fotos simultaneas",
      dataNascimento: "2016-01-01",
      endereco: "Rua F, 1",
    });
    await executa(
      "teste.consentimentoImagem",
      "update paciente set consentimento_imagem_em = now() where id = $1",
      [paciente.id],
    );
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id);

    const fotos = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        dadosFoto.criar(A.profissionalId, sessao!.id, {
          caminhoArquivo: caminhoFalso(`simultanea-${i}`),
          nomeOriginal: `IMG_${i}.jpg`,
          tamanhoBytes: 1000,
          mime: "image/jpeg",
        }),
      ),
    );

    expect(fotos.filter(Boolean)).toHaveLength(MAX_FOTOS_POR_SESSAO);
    expect(await dadosFoto.listarPorSessao(A.profissionalId, sessao!.id)).toHaveLength(
      MAX_FOTOS_POR_SESSAO,
    );
  });

  it("B nao le nem remove foto da sessao de A", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const fotos = await dadosFoto.listarPorSessao(A.profissionalId, sessao!.id);

    expect(await dadosArquivo.buscarPorChave(B.profissionalId, fotos[0].caminhoArquivo)).toBeNull();
    expect(await dadosFoto.remover(B.profissionalId, fotos[0].id)).toBeNull();
    expect(await dadosFoto.listarPorSessao(A.profissionalId, sessao!.id)).toHaveLength(
      MAX_FOTOS_POR_SESSAO,
    );
  });
});

describe("assinatura", () => {
  it("registra quem assinou (controle positivo)", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const assinatura = await dadosAssinatura.criar(
      A.profissionalId,
      sessao!.id,
      A.responsavelId,
      caminhoFalso("1"),
    );
    expect(assinatura?.responsavelId).toBe(A.responsavelId);
  });

  /** A assinatura e prova de quem assinou: responsavel de outro paciente nao entra. */
  it("recusa responsavel que nao e do paciente da sessao", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const assinatura = await dadosAssinatura.criar(
      A.profissionalId,
      sessao!.id,
      B.responsavelId,
      caminhoFalso("2"),
    );
    expect(assinatura).toBeNull();
  });

  it("B nao le a assinatura da sessao de A", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    expect(await dadosAssinatura.listarPorSessao(B.profissionalId, sessao!.id)).toHaveLength(0);
    expect(await dadosArquivo.buscarPorChave(B.profissionalId, caminhoFalso("1"))).toBeNull();
  });
});

describe("check-out", () => {
  it("finaliza gravando textos e checkout_em na mesma escrita", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const fechada = await dadosSessao.finalizar(A.profissionalId, sessao!.id, {
      observacao: "correu bem",
      orientacaoCasa: "repetir 3x por semana",
    });

    expect(fechada?.checkoutEm).toBeInstanceOf(Date);
    expect(fechada?.observacao).toBe("correu bem");
  });

  it("finalizar de novo nao muda nada", async () => {
    const sessoes = await dadosSessao.listarPorPaciente(A.profissionalId, A.pacienteId);
    const finalizada = sessoes.find((s) => s.checkoutEm !== null)!;

    const repetida = await dadosSessao.finalizar(A.profissionalId, finalizada.id, {
      observacao: "SOBRESCRITO",
      orientacaoCasa: null,
    });

    expect(repetida).toBeNull();
    const depois = await dadosSessao.buscarPorId(A.profissionalId, finalizada.id);
    expect(depois?.observacao).toBe("correu bem");
  });

  /** Rascunho atrasado nao pode reescrever sessao ja fechada. */
  it("salvarTextos nao altera sessao finalizada", async () => {
    const sessoes = await dadosSessao.listarPorPaciente(A.profissionalId, A.pacienteId);
    const finalizada = sessoes.find((s) => s.checkoutEm !== null)!;

    expect(
      await dadosSessao.salvarTextos(A.profissionalId, finalizada.id, {
        observacao: "ATRASADO",
        orientacaoCasa: null,
      }),
    ).toBe(false);

    const depois = await dadosSessao.buscarPorId(A.profissionalId, finalizada.id);
    expect(depois?.observacao).toBe("correu bem");
  });

  it("A nao finaliza sessao de B", async () => {
    const sessaoDeB = await dadosSessao.iniciarOuRetomar(B.profissionalId, B.pacienteId);
    expect(
      await dadosSessao.finalizar(A.profissionalId, sessaoDeB!.id, {
        observacao: null,
        orientacaoCasa: null,
      }),
    ).toBeNull();
    expect((await dadosSessao.buscarPorId(B.profissionalId, sessaoDeB!.id))?.checkoutEm).toBeNull();
  });

  it("historico vem do mais recente para o mais antigo", async () => {
    const nova = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const sessoes = await dadosSessao.listarPorPaciente(A.profissionalId, A.pacienteId);

    expect(sessoes.length).toBeGreaterThan(1);
    expect(sessoes[0].id).toBe(nova!.id);
    for (let i = 1; i < sessoes.length; i++) {
      expect(sessoes[i - 1].checkinEm.getTime()).toBeGreaterThanOrEqual(
        sessoes[i].checkinEm.getTime(),
      );
    }
  });
});

describe("voltar sem atender", () => {
  it("apaga o check-in que ficou vazio", async () => {
    const paciente = await dadosPaciente.criar(A.profissionalId, {
      nome: "Paciente voltar",
      dataNascimento: "2016-01-01",
      endereco: "Rua V, 1",
    });
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id);

    expect(await dadosSessao.cancelarVazia(A.profissionalId, sessao!.id)).toBe(true);
    expect(await dadosSessao.listarPorPaciente(A.profissionalId, paciente.id)).toHaveLength(0);
  });

  it("nao apaga sessao com texto gravado", async () => {
    const sessao = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    await dadosSessao.salvarTextos(A.profissionalId, sessao!.id, { observacao: "anotado", orientacaoCasa: null });

    expect(await dadosSessao.cancelarVazia(A.profissionalId, sessao!.id)).toBe(false);
    expect(await dadosSessao.buscarPorId(A.profissionalId, sessao!.id)).not.toBeNull();
  });

  it("A nao apaga o check-in vazio de B", async () => {
    const sessaoDeB = await dadosSessao.iniciarOuRetomar(B.profissionalId, B.pacienteId);

    expect(await dadosSessao.cancelarVazia(A.profissionalId, sessaoDeB!.id)).toBe(false);
    expect(await dadosSessao.buscarPorId(B.profissionalId, sessaoDeB!.id)).not.toBeNull();
  });
});

describe("sessoes abertas", () => {
  it("lista so as abertas do proprio profissional", async () => {
    const aberta = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    const deB = await dadosSessao.iniciarOuRetomar(B.profissionalId, B.pacienteId);

    const ids = (await dadosSessao.listarAbertas(A.profissionalId)).map((s) => s.id);
    expect(ids).toContain(aberta!.id);
    expect(ids).not.toContain(deB!.id);
  });

  it("sessao finalizada sai da lista", async () => {
    const aberta = await dadosSessao.iniciarOuRetomar(A.profissionalId, A.pacienteId);
    await dadosSessao.finalizar(A.profissionalId, aberta!.id, { observacao: null, orientacaoCasa: null });

    const ids = (await dadosSessao.listarAbertas(A.profissionalId)).map((s) => s.id);
    expect(ids).not.toContain(aberta!.id);
  });
});

describe("edicao de sessao finalizada", () => {
  const dadosPac = { nome: "Paciente edicao", dataNascimento: "2015-01-01", endereco: "Rua E" };

  async function finalizada() {
    const paciente = await dadosPaciente.criar(A.profissionalId, dadosPac);
    const aberta = await dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id);
    await dadosSessao.finalizar(A.profissionalId, aberta!.id, { observacao: "antes", orientacaoCasa: null });
    return (await dadosSessao.buscarPorId(A.profissionalId, aberta!.id))!;
  }

  it("troca textos e move a data preservando horario e duracao", async () => {
    const sessao = await finalizada();
    const ok = await dadosSessao.editar(A.profissionalId, sessao.id, {
      data: "2026-01-10",
      observacao: "depois",
      orientacaoCasa: "em casa",
      valor: "175.50",
    });
    expect(ok).toBe(true);

    const editada = (await dadosSessao.buscarPorId(A.profissionalId, sessao.id))!;
    expect(paraCampoData(editada.checkinEm)).toBe("2026-01-10");
    expect(editada.checkinEm.getHours()).toBe(sessao.checkinEm.getHours());
    expect(editada.checkinEm.getMinutes()).toBe(sessao.checkinEm.getMinutes());
    expect(editada.checkoutEm!.getTime() - editada.checkinEm.getTime()).toBe(
      sessao.checkoutEm!.getTime() - sessao.checkinEm.getTime(),
    );
    expect(editada.observacao).toBe("depois");
    expect(editada.orientacaoCasa).toBe("em casa");
    expect(editada.valor).toBe("175.50");
  });

  it("B nao edita a sessao de A", async () => {
    const sessao = await finalizada();
    const dados = { data: "2026-01-10", observacao: "invasao", orientacaoCasa: null, valor: null };
    expect(await dadosSessao.editar(B.profissionalId, sessao.id, dados)).toBe(false);
    expect((await dadosSessao.buscarPorId(A.profissionalId, sessao.id))?.observacao).toBe("antes");
  });

  it("sessao aberta nao e editada por aqui", async () => {
    const paciente = await dadosPaciente.criar(A.profissionalId, dadosPac);
    const aberta = await dadosSessao.iniciarOuRetomar(A.profissionalId, paciente.id);
    const dados = { data: "2026-01-10", observacao: "x", orientacaoCasa: null, valor: null };
    expect(await dadosSessao.editar(A.profissionalId, aberta!.id, dados)).toBe(false);
  });

  it("paciente anonimizado nao recebe texto novo", async () => {
    const sessao = await finalizada();
    await dadosPaciente.anonimizar(A.profissionalId, sessao.pacienteId);
    const dados = { data: "2026-01-10", observacao: "nome do paciente", orientacaoCasa: null, valor: null };
    expect(await dadosSessao.editar(A.profissionalId, sessao.id, dados)).toBe(false);
  });
});
