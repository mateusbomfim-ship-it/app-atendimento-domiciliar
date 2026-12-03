import sharp from "sharp";

export const MIMES_ACEITOS_NA_ENTRADA = ["image/jpeg", "image/png", "image/webp"] as const;
export type MimeAceito = (typeof MIMES_ACEITOS_NA_ENTRADA)[number];

export const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;

/** Maior lado da imagem gravada. Foto de celular chega com 4000px e nao precisa. */
const MAIOR_LADO = 1600;

/**
 * Teto de pixels da ENTRADA. Os 5 MB nao bastam: um PNG de cor solida de
 * 16000x16000 cabe em 5 MB e descomprime para ~1 GB de memoria. O padrao do
 * sharp (268 milhoes) deixa isso passar; 50 milhoes ainda cobre camera de 48 MP.
 */
const MAX_PIXELS_ENTRADA = 50_000_000;

export type ImagemProcessada = {
  bytes: Buffer;
  mime: string;
  tamanhoBytes: number;
};

export class ImagemInvalida extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "ImagemInvalida";
  }
}

/**
 * Reconhece o formato pelos primeiros bytes do arquivo, nao pela extensao nem
 * pelo Content-Type do upload — os dois vem do cliente e mentem de graca
 * (regra 11).
 *
 * Serve tambem para nao entregar bytes arbitrarios ao decodificador: se nem a
 * assinatura bate, o arquivo e recusado antes de o sharp encostar nele.
 */
function formatoPelaAssinatura(bytes: Buffer): MimeAceito | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, i) => bytes[i] === byte)) return "image/png";

  // RIFF....WEBP
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }

  return null;
}

/**
 * Valida e reprocessa. A saida NUNCA e o arquivo que chegou: o sharp decodifica
 * e reencoda, e o que sai nao carrega EXIF nenhum.
 *
 * Isso e o que cumpre a regra 10 — a camera do celular embute GPS no EXIF, e o
 * endereco de um paciente nao pode chegar ao disco escondido dentro do JPEG.
 * Nao ha modo "copiar o arquivo original": o unico caminho para o disco passa
 * por aqui.
 */
export async function processarImagem(bytes: Buffer): Promise<ImagemProcessada> {
  if (bytes.length === 0) throw new ImagemInvalida("arquivo vazio");
  if (bytes.length > TAMANHO_MAXIMO_BYTES) {
    throw new ImagemInvalida("imagem acima de 5 MB");
  }

  const assinatura = formatoPelaAssinatura(bytes);
  if (!assinatura) throw new ImagemInvalida("formato não suportado — use JPEG, PNG ou WebP");

  let processada: Buffer;
  try {
    // `withMetadata` NAO e chamado de proposito: sem ele o sharp descarta EXIF,
    // ICC e qualquer outro metadado.
    processada = await sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS_ENTRADA })
      .rotate() // aplica a orientacao do EXIF antes de descarta-lo
      .resize({ width: MAIOR_LADO, height: MAIOR_LADO, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    // Nao repassa a mensagem do sharp: ela pode conter caminho de arquivo.
    throw new ImagemInvalida("não foi possível ler a imagem");
  }

  // Tudo sai como WebP: um formato so na saida simplifica armazenamento e
  // entrega, e 'image/webp' esta na lista que o CHECK da tabela aceita. A
  // entrada continua aceitando JPEG, PNG e WebP.
  return { bytes: processada, mime: "image/webp", tamanhoBytes: processada.length };
}

/**
 * Foto armazenada (WebP) para dentro do PDF: o pdf-lib so embute JPEG e PNG.
 * Menor que a original para o relatorio nao pesar no WhatsApp.
 */
export function fotoParaRelatorio(bytes: Buffer): Promise<Buffer> {
  return sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS_ENTRADA })
    .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78 })
    .toBuffer();
}

/**
 * A assinatura vem do canvas como PNG e nao tem EXIF, mas passa pelo mesmo
 * caminho: nada chega ao disco sem ser reencodado. PNG preserva o traco preto
 * sobre fundo transparente melhor que JPEG.
 */
export async function processarAssinatura(bytes: Buffer): Promise<ImagemProcessada> {
  if (bytes.length === 0) throw new ImagemInvalida("assinatura vazia");
  if (bytes.length > TAMANHO_MAXIMO_BYTES) throw new ImagemInvalida("assinatura acima de 5 MB");

  if (formatoPelaAssinatura(bytes) !== "image/png") {
    throw new ImagemInvalida("assinatura precisa ser PNG");
  }

  try {
    const processada = await sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS_ENTRADA })
      .resize({ width: 1200, height: 600, fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return { bytes: processada, mime: "image/png", tamanhoBytes: processada.length };
  } catch {
    throw new ImagemInvalida("não foi possível ler a assinatura");
  }
}
