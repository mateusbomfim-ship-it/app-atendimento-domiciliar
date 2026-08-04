import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Armazenamento de foto e assinatura de paciente.
 *
 * ESTA E A PARTE MAIS SENSIVEL DO SISTEMA: sao imagens de criancas em contexto
 * de saude. Tres invariantes valem para as duas implementacoes:
 *
 *  1. A chave e gerada aqui, no servidor, com 32 bytes do gerador
 *     criptografico. NUNCA deriva do nome enviado, do id do paciente ou de um
 *     contador. Nao ha o que adivinhar nem o que enumerar.
 *  2. Nada e publico. No disco, o diretorio fica fora da arvore servida; no S3,
 *     o bucket precisa estar privado e nenhum objeto recebe ACL de leitura. A
 *     unica saida e a rota /app/arquivo/[id], que confere a posse.
 *  3. `listarChaves()` existe para a rotina de orfaos — arquivo que sobrou no
 *     storage sem linha correspondente no banco e dado de paciente esquecido.
 */

/** 32 bytes em hexadecimal. E o formato que o CHECK das tabelas exige. */
const PADRAO_CHAVE = /^[0-9a-f]{64}$/;

export interface Armazenamento {
  gravar(chave: string, bytes: Buffer, mime: string): Promise<void>;
  ler(chave: string): Promise<Buffer>;
  /** Nao falha se a chave ja nao existir. */
  apagar(chave: string): Promise<void>;
  listarChaves(): AsyncIterable<string>;
}

/**
 * 256 bits de entropia. Bem acima de um UUIDv4 (122 bits), e a chave e o unico
 * segredo que separa a foto de quem tiver a URL — a rota ainda confere a posse,
 * mas a imprevisibilidade e a primeira barreira.
 */
export function gerarChave(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Recusa qualquer coisa que nao seja hexadecimal puro.
 *
 * A chave chega pela URL. Sem esta checagem, `..%2F..%2Fetc%2Fpasswd` viraria
 * caminho de arquivo no disco e prefixo no bucket.
 */
function validarChave(chave: string): string {
  if (!PADRAO_CHAVE.test(chave)) throw new Error("chave de arquivo invalida");
  return chave;
}

// ---------------------------------------------------------------- disco local

class ArmazenamentoEmDisco implements Armazenamento {
  constructor(private readonly raiz: string) {}

  /** Dois niveis de shard: 65 mil diretorios em vez de um com tudo dentro. */
  private caminho(chave: string): string {
    const segura = validarChave(chave);
    return join(this.raiz, segura.slice(0, 2), segura.slice(2, 4), segura);
  }

  async gravar(chave: string, bytes: Buffer): Promise<void> {
    const destino = this.caminho(chave);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, bytes);
  }

  ler(chave: string): Promise<Buffer> {
    return readFile(this.caminho(chave));
  }

  async apagar(chave: string): Promise<void> {
    try {
      await unlink(this.caminho(chave));
    } catch (erro) {
      // Ja nao existir e o resultado desejado, nao um erro.
      if ((erro as NodeJS.ErrnoException)?.code !== "ENOENT") throw erro;
    }
  }

  async *listarChaves(): AsyncIterable<string> {
    let entradas;
    try {
      entradas = await readdir(this.raiz, { recursive: true, withFileTypes: true });
    } catch (erro) {
      // Diretorio ainda nao criado: nenhum arquivo, nenhum orfao.
      if ((erro as NodeJS.ErrnoException)?.code === "ENOENT") return;
      throw erro;
    }

    for (const entrada of entradas) {
      // O nome do arquivo E a chave. Qualquer coisa fora do padrao nao foi
      // gravada por aqui e nao e tratada como chave.
      if (entrada.isFile() && PADRAO_CHAVE.test(entrada.name)) yield entrada.name;
    }
  }
}

// ------------------------------------------------------------------------- S3

type ClienteS3 = import("@aws-sdk/client-s3").S3Client;

class ArmazenamentoEmS3 implements Armazenamento {
  private cliente?: ClienteS3;

  constructor(
    private readonly bucket: string,
    private readonly configuracao: {
      region: string;
      endpoint?: string;
      forcePathStyle: boolean;
      credentials: { accessKeyId: string; secretAccessKey: string };
    },
  ) {}

  /**
   * Import dinamico: o SDK da AWS pesa quase 10 MB e nao tem por que ser
   * carregado em desenvolvimento, onde o armazenamento e o disco.
   */
  private async obterCliente(): Promise<ClienteS3> {
    if (!this.cliente) {
      const { S3Client } = await import("@aws-sdk/client-s3");
      this.cliente = new S3Client(this.configuracao);
    }
    return this.cliente;
  }

  async gravar(chave: string, bytes: Buffer, mime: string): Promise<void> {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const cliente = await this.obterCliente();
    await cliente.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: validarChave(chave),
        Body: bytes,
        ContentType: mime,
        // Sem ACL publica, em nenhuma hipotese. O bucket tambem deve estar com
        // "block public access" ligado — isto aqui e a segunda tranca.
        CacheControl: "private, no-store",
      }),
    );
  }

  async ler(chave: string): Promise<Buffer> {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const cliente = await this.obterCliente();
    const resposta = await cliente.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: validarChave(chave) }),
    );
    if (!resposta.Body) throw new Error("objeto sem conteudo");
    return Buffer.from(await resposta.Body.transformToByteArray());
  }

  async apagar(chave: string): Promise<void> {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const cliente = await this.obterCliente();
    // DeleteObject no S3 e idempotente: chave inexistente devolve sucesso.
    await cliente.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: validarChave(chave) }),
    );
  }

  async *listarChaves(): AsyncIterable<string> {
    const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
    const cliente = await this.obterCliente();

    let continuacao: string | undefined;
    do {
      const resposta = await cliente.send(
        new ListObjectsV2Command({ Bucket: this.bucket, ContinuationToken: continuacao }),
      );
      for (const objeto of resposta.Contents ?? []) {
        if (objeto.Key && PADRAO_CHAVE.test(objeto.Key)) yield objeto.Key;
      }
      continuacao = resposta.IsTruncated ? resposta.NextContinuationToken : undefined;
    } while (continuacao);
  }
}

// -------------------------------------------------------------------- fabrica

function exigir(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`${nome} nao definida — veja o .env.example`);
  return valor;
}

let instancia: Armazenamento | undefined;

export function obterArmazenamento(): Armazenamento {
  if (instancia) return instancia;

  const modo = process.env.ARMAZENAMENTO ?? "disco";

  if (modo === "s3") {
    instancia = new ArmazenamentoEmS3(exigir("S3_BUCKET"), {
      region: process.env.S3_REGION ?? "us-east-1",
      // Endpoint proprio para provedores compativeis (MinIO, R2, Backblaze).
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: exigir("S3_ACCESS_KEY_ID"),
        secretAccessKey: exigir("S3_SECRET_ACCESS_KEY"),
      },
    });
  } else if (modo === "disco") {
    instancia = new ArmazenamentoEmDisco(resolve(exigir("DIRETORIO_ARQUIVOS")));
  } else {
    throw new Error(`ARMAZENAMENTO invalido: "${modo}". Use "disco" ou "s3".`);
  }

  return instancia;
}

/** Usado nos testes, para trocar a implementacao sem reiniciar o processo. */
export function definirArmazenamento(novo: Armazenamento | undefined): void {
  instancia = novo;
}
