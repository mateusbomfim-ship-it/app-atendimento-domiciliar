/**
 * Entrega e exclusao de arquivo de paciente.
 *
 * Os tres casos que a etapa pediu explicitamente:
 *
 *  1. foto com GPS no EXIF nao carrega o GPS depois do processamento
 *     (em imagem.teste.ts, que e onde o processamento mora)
 *  2. profissional B recebe 404 no arquivo de um paciente de A
 *  3. .php renomeado para .jpg e recusado
 *
 * O caso 2 e testado contra a PROPRIA ROTA, importando o handler e trocando a
 * sessao — nao contra uma reimplementacao da regra.
 */

import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { definirArmazenamento, gerarChave, obterArmazenamento } from "@/lib/armazenamento";
import { processarImagem } from "@/lib/imagem";
import { exigirProfissional, lerSessaoAtual } from "@/lib/sessao-login";

import { encerrarPool } from "./conexao";
import * as dadosAssinatura from "./assinatura-sessao";
import { executa } from "./consulta";
import * as dadosFoto from "./foto-sessao";
import * as dadosPaciente from "./paciente";
import * as dadosProfissional from "./profissional";
import * as dadosResponsavel from "./responsavel";
import * as dadosSessao from "./sessao";

vi.mock("@/lib/sessao-login", () => ({
  lerSessaoAtual: vi.fn(),
  exigirProfissional: vi.fn(),
}));

const SUFIXO = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Cenario = {
  profissionalId: string;
  pacienteId: string;
  sessaoId: string;
  responsavelId: string;
};

let diretorio: string;
let A: Cenario;
let B: Cenario;

async function montarCenario(rotulo: string): Promise<Cenario> {
  const profissional = await dadosProfissional.criar({
    nome: `Profissional ${rotulo}`,
    registroConselho: `CREFITO-${rotulo}`,
    especialidade: "terapeuta_ocupacional",
    email: `teste-arquivo-${rotulo}-${SUFIXO}@exemplo.com`,
    senhaHash: "$argon2id$hash-de-mentira-nao-usado-neste-teste",
  });

  const paciente = await dadosPaciente.criar(profissional.id, {
    nome: `Paciente do ${rotulo}`,
    dataNascimento: "2015-03-10",
    endereco: `Rua ${rotulo}, 100`,
  });

  await executa(
    "teste.consentimentoImagem",
    "update paciente set consentimento_imagem_em = now() where id = $1",
    [paciente.id],
  );

  const responsavel = await dadosResponsavel.criar(profissional.id, paciente.id, {
    nome: `Responsavel do ${rotulo}`,
    telefone: "11999990000",
    parentesco: "mae",
  });

  const sessao = await dadosSessao.iniciarOuRetomar(profissional.id, paciente.id);

  return {
    profissionalId: profissional.id,
    pacienteId: paciente.id,
    sessaoId: sessao!.id,
    responsavelId: responsavel!.id,
  };
}

/** Grava uma foto de verdade: processa, guarda no storage e cria a linha. */
async function anexarFoto(cenario: Cenario, origem: Buffer) {
  const processada = await processarImagem(origem);
  const chave = gerarChave();

  const foto = await dadosFoto.criar(cenario.profissionalId, cenario.sessaoId, {
    caminhoArquivo: chave,
    nomeOriginal: "IMG_0001.jpg",
    tamanhoBytes: processada.tamanhoBytes,
    mime: processada.mime,
  });
  await obterArmazenamento().gravar(chave, processada.bytes, processada.mime);

  return { chave, fotoId: foto!.id };
}

function jpegComGps(): Promise<Buffer> {
  return sharp({ create: { width: 40, height: 30, channels: 3, background: "#c82828" } })
    .withExif({
      IFD0: { Make: "ACME" },
      IFD3: { GPSLatitudeRef: "S", GPSLatitude: "23/1 33/1 0/1" },
    })
    .jpeg()
    .toBuffer();
}

async function pedirArquivo(comoProfissionalId: string | null, chave: string) {
  if (comoProfissionalId) {
    vi.mocked(lerSessaoAtual).mockResolvedValue({
      id: comoProfissionalId,
      nome: "Profissional",
      email: "sessao@exemplo.com",
      trocarSenha: false,
    });
  } else {
    vi.mocked(lerSessaoAtual).mockResolvedValue(null);
  }

  const { GET } = await import("@/app/app/arquivo/[id]/route");
  return GET(new Request("http://localhost/app/arquivo/x"), {
    params: Promise.resolve({ id: chave }),
  });
}

beforeAll(async () => {
  diretorio = await mkdtemp(join(tmpdir(), "teste-armazenamento-"));
  process.env.DIRETORIO_ARQUIVOS = diretorio;
  process.env.ARMAZENAMENTO = "disco";
  definirArmazenamento(undefined);

  A = await montarCenario("A");
  B = await montarCenario("B");
}, 30_000);

afterAll(async () => {
  // Sessao antes de paciente: os RESTRICT de assinatura e registro exigem.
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
  definirArmazenamento(undefined);
  await rm(diretorio, { recursive: true, force: true });
  await encerrarPool();
});

describe("entrega de arquivo", () => {
  it("A recebe a propria foto (controle positivo)", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());

    const resposta = await pedirArquivo(A.profissionalId, chave);

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("image/webp");
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
  });

  /** O caso 2 do enunciado. */
  it("B recebe 404 na foto de um paciente de A", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());

    const resposta = await pedirArquivo(B.profissionalId, chave);

    expect(resposta.status).toBe(404);
    expect(await resposta.arrayBuffer()).toHaveProperty("byteLength", 0);
  });

  it("sem sessao tambem da 404, nao 401 nem redirecionamento", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());

    const resposta = await pedirArquivo(null, chave);

    expect(resposta.status).toBe(404);
  });

  it("chave inexistente e chave malformada dao o mesmo 404", async () => {
    const inexistente = await pedirArquivo(A.profissionalId, gerarChave());
    const malformada = await pedirArquivo(A.profissionalId, "../../etc/passwd");

    expect(inexistente.status).toBe(404);
    expect(malformada.status).toBe(404);
  });

  it("linha no banco sem arquivo no storage tambem da 404", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());
    await obterArmazenamento().apagar(chave);

    expect((await pedirArquivo(A.profissionalId, chave)).status).toBe(404);
  });
});

describe("o que chega ao storage", () => {
  /** O caso 1 do enunciado, conferido no arquivo realmente gravado. */
  it("o arquivo em disco nao contem GPS nem marca da camera", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());

    const gravado = await obterArmazenamento().ler(chave);
    const metadados = await sharp(gravado).metadata();

    expect(metadados.exif).toBeUndefined();
    expect(metadados.format).toBe("webp");
    expect(gravado.toString("latin1")).not.toContain("GPS");
    expect(gravado.toString("latin1")).not.toContain("ACME");
  });

  /** O caso 3 do enunciado. */
  it("um .php renomeado para .jpg e recusado antes de virar arquivo", async () => {
    const php = Buffer.from('<?php system($_GET["cmd"]); ?>', "utf8");

    await expect(processarImagem(php)).rejects.toThrow(/formato não suportado/);

    // E nada foi para o storage: nenhuma chave nova apareceu.
    const antes: string[] = [];
    for await (const chave of obterArmazenamento().listarChaves()) antes.push(chave);
    await expect(processarImagem(php)).rejects.toThrow();
    const depois: string[] = [];
    for await (const chave of obterArmazenamento().listarChaves()) depois.push(chave);

    expect(depois).toHaveLength(antes.length);
  });

  it("o nome do arquivo em disco nao guarda o nome enviado", async () => {
    const { chave } = await anexarFoto(A, await jpegComGps());

    expect(chave).toMatch(/^[0-9a-f]{64}$/);
    expect(chave).not.toContain("IMG");
    // E o arquivo esta mesmo la, sob a chave opaca.
    await expect(readFile(join(diretorio, chave.slice(0, 2), chave.slice(2, 4), chave))).resolves
      .toBeDefined();
  });
});

describe("falha no storage", () => {
  it("assinatura cujo arquivo nao foi gravado nao deixa linha no banco", async () => {
    vi.mocked(exigirProfissional).mockResolvedValue({
      id: B.profissionalId,
      nome: "Profissional",
      email: "sessao@exemplo.com",
      trocarSenha: false,
    });
    const real = obterArmazenamento();
    definirArmazenamento({
      gravar: () => Promise.reject(new Error("storage fora do ar")),
      ler: (chave) => real.ler(chave),
      apagar: (chave) => real.apagar(chave),
      listarChaves: () => real.listarChaves(),
    });

    const png = await sharp({
      create: { width: 200, height: 100, channels: 4, background: "#0000" },
    })
      .png()
      .toBuffer();
    const formulario = new FormData();
    formulario.set("responsavelId", B.responsavelId);
    formulario.set("assinatura", new File([new Uint8Array(png)], "assinatura.png"));

    try {
      const { salvarAssinatura } = await import("@/app/app/sessao/[id]/acoes");
      await expect(salvarAssinatura(B.sessaoId, {}, formulario)).rejects.toThrow(/fora do ar/);
    } finally {
      definirArmazenamento(real);
    }

    expect(await dadosAssinatura.listarPorSessao(B.profissionalId, B.sessaoId)).toHaveLength(0);
  });
});

describe("anonimizacao", () => {
  it("apaga identificacao e devolve as chaves, preservando o clinico", async () => {
    // Reaproveita uma foto ja anexada: a sessao de A esta com a cota de 6 cheia
    // por causa dos testes anteriores, e anexar mais uma seria recusado.
    const fotos = await dadosFoto.listarPorSessao(A.profissionalId, A.sessaoId);
    expect(fotos.length).toBeGreaterThan(0);
    const chave = fotos[0].caminhoArquivo;

    const { anonimizado, chavesParaApagar } = await dadosPaciente.anonimizar(
      A.profissionalId,
      A.pacienteId,
    );
    expect(anonimizado).toBe(true);
    expect(chavesParaApagar).toContain(chave);

    const paciente = await dadosPaciente.buscarPorId(A.profissionalId, A.pacienteId);
    expect(paciente?.nome).toBeNull();
    expect(paciente?.endereco).toBeNull();
    expect(paciente?.situacao).toBe("anonimizado");
    expect(paciente?.anonimizadoEm).toBeInstanceOf(Date);

    const responsaveis = await dadosResponsavel.listarPorPaciente(A.profissionalId, A.pacienteId);
    expect(responsaveis[0].nome).toBeNull();
    expect(responsaveis[0].telefone).toBeNull();
    // O parentesco fica: nao identifica ninguem e e contexto clinico.
    expect(responsaveis[0].parentesco).toBe("mae");

    // A sessao continua: e prontuario.
    expect(await dadosSessao.listarPorPaciente(A.profissionalId, A.pacienteId)).not.toHaveLength(0);
    // As fotos sumiram do banco.
    expect(await dadosFoto.listarPorSessao(A.profissionalId, A.sessaoId)).toHaveLength(0);
  });

  it("depois de apagar as chaves, o arquivo some do storage", async () => {
    const chave = gerarChave();
    await obterArmazenamento().gravar(chave, Buffer.from("conteudo"), "image/webp");
    await obterArmazenamento().apagar(chave);

    await expect(obterArmazenamento().ler(chave)).rejects.toThrow();
  });

  it("anonimizar duas vezes nao faz nada na segunda", async () => {
    const { anonimizado } = await dadosPaciente.anonimizar(A.profissionalId, A.pacienteId);
    expect(anonimizado).toBe(false);
  });

  it("depois de anonimizado nao aceita responsavel, foto nem assinatura novos", async () => {
    // A sessao de A continua aberta e a cota de fotos foi liberada pela
    // anonimizacao: sem a trava de situacao, as tres escritas passariam.
    const [responsavel] = await dadosResponsavel.listarPorPaciente(A.profissionalId, A.pacienteId);
    const contato = { nome: "Nome novo", telefone: "11988887777", parentesco: "pai" };

    expect(await dadosResponsavel.criar(A.profissionalId, A.pacienteId, contato)).toBeNull();
    expect(await dadosResponsavel.atualizar(A.profissionalId, responsavel.id, contato)).toBeNull();
    expect(
      await dadosFoto.criar(A.profissionalId, A.sessaoId, {
        caminhoArquivo: gerarChave(),
        nomeOriginal: "IMG_0002.jpg",
        tamanhoBytes: 10,
        mime: "image/webp",
      }),
    ).toBeNull();
    expect(
      await dadosAssinatura.criar(A.profissionalId, A.sessaoId, responsavel.id, gerarChave()),
    ).toBeNull();

    const paciente = await dadosPaciente.buscarPorId(A.profissionalId, A.pacienteId);
    expect(paciente?.consentimentoImagemEm).toBeNull();
  });

  it("depois de anonimizado a edicao devolve null em vez de estourar o CHECK", async () => {
    const editado = await dadosPaciente.atualizar(A.profissionalId, A.pacienteId, {
      nome: "Nome de volta",
      dataNascimento: "2015-03-10",
      endereco: "Rua nova, 1",
    });

    expect(editado).toBeNull();
    expect((await dadosPaciente.buscarPorId(A.profissionalId, A.pacienteId))?.nome).toBeNull();
  });

  it("A nao anonimiza o paciente de B", async () => {
    const { anonimizado } = await dadosPaciente.anonimizar(A.profissionalId, B.pacienteId);
    expect(anonimizado).toBe(false);
    expect((await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId))?.nome).toBe(
      "Paciente do B",
    );
  });
});

describe("arquivos orfaos", () => {
  it("detecta arquivo que existe no storage e nao no banco", async () => {
    const orfa = createHash("sha256").update(`orfa-${SUFIXO}`).digest("hex");
    await obterArmazenamento().gravar(orfa, Buffer.from("sobrou"), "image/webp");

    const { listarTodasAsChaves } = await import("./arquivo");
    const conhecidas = new Set((await listarTodasAsChaves()).map((linha) => linha.chave));

    const encontradas: string[] = [];
    for await (const chave of obterArmazenamento().listarChaves()) {
      if (!conhecidas.has(chave)) encontradas.push(chave);
    }

    expect(encontradas).toContain(orfa);
    expect(conhecidas.has(orfa)).toBe(false);
  });
});

describe("exclusao fisica", () => {
  it("apaga tudo na ordem certa e devolve as chaves", async () => {
    const { chave } = await anexarFoto(B, await jpegComGps());

    const { excluido, chavesParaApagar } = await dadosPaciente.excluirFisicamente(
      B.profissionalId,
      B.pacienteId,
    );

    expect(excluido).toBe(true);
    expect(chavesParaApagar).toContain(chave);
    expect(await dadosPaciente.buscarPorId(B.profissionalId, B.pacienteId)).toBeNull();
    expect(await dadosSessao.listarPorPaciente(B.profissionalId, B.pacienteId)).toHaveLength(0);
  });
});
