import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Armazenamento de foto e assinatura.
 *
 * Regra 9: arquivo de paciente nunca e publico. Nada aqui escreve em /public —
 * o diretorio fica fora da arvore servida, e a unica forma de ler e a rota
 * autenticada /api/arquivos/[caminho], que confere a posse antes de responder.
 *
 * O nome do arquivo e 32 bytes aleatorios em hex. Nao carrega o nome enviado
 * pelo usuario, nao carrega id de paciente, nao e sequencial: nao ha o que
 * adivinhar nem o que enumerar. O mesmo formato de 64 hex e exigido pelo CHECK
 * das tabelas foto_sessao e assinatura_sessao.
 */

const PADRAO_CAMINHO = /^[0-9a-f]{64}$/;

function raiz(): string {
  const configurado = process.env.DIRETORIO_ARQUIVOS;
  if (!configurado) {
    throw new Error("DIRETORIO_ARQUIVOS nao definida — veja o .env.example");
  }
  return resolve(configurado);
}

export function gerarCaminhoArquivo(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Traduz o identificador opaco em caminho de disco, com dois niveis de shard
 * para nao acumular dezenas de milhares de arquivos num diretorio so.
 *
 * O `PADRAO_CAMINHO` aqui nao e enfeite: e ele que impede `..%2F..%2Fetc%2Fpasswd`
 * de virar caminho. O identificador chega pela URL da rota de arquivos, entao
 * so hexadecimal passa.
 */
function caminhoNoDisco(caminhoArquivo: string): string {
  if (!PADRAO_CAMINHO.test(caminhoArquivo)) {
    throw new Error("identificador de arquivo invalido");
  }
  return join(raiz(), caminhoArquivo.slice(0, 2), caminhoArquivo.slice(2, 4), caminhoArquivo);
}

export async function gravarArquivo(caminhoArquivo: string, bytes: Buffer): Promise<void> {
  const destino = caminhoNoDisco(caminhoArquivo);
  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, bytes);
}

export function lerArquivo(caminhoArquivo: string): Promise<Buffer> {
  return readFile(caminhoNoDisco(caminhoArquivo));
}

/**
 * Apagar arquivo que ja nao existe nao e erro: o cascade do banco pode ter
 * levado a linha antes, ou uma tentativa anterior falhou no meio. Qualquer
 * outra falha sobe.
 */
export async function apagarArquivo(caminhoArquivo: string): Promise<void> {
  try {
    await unlink(caminhoNoDisco(caminhoArquivo));
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException)?.code !== "ENOENT") throw erro;
  }
}
