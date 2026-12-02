/**
 * Regra 10: o GPS que a camera do celular embute no EXIF nao pode chegar ao
 * disco. O endereco de um paciente escondido dentro de um JPEG e um vazamento
 * silencioso — ninguem olha o EXIF de uma foto de prontuario.
 *
 * Regra 11: o formato e conferido pelo CONTEUDO, nunca pela extensao nem pelo
 * Content-Type, que vem do cliente e mentem de graca.
 */

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { ImagemInvalida, processarAssinatura, processarImagem } from "./imagem";

/** JPEG com coordenada de GPS no EXIF, como sai de um celular. */
async function jpegComGps(): Promise<Buffer> {
  return sharp({
    create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .withExif({
      IFD0: { Make: "ACME", Model: "Telefone" },
      IFD3: {
        GPSLatitudeRef: "S",
        GPSLatitude: "23/1 33/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "46/1 38/1 0/1",
      },
    })
    .jpeg()
    .toBuffer();
}

describe("processarImagem", () => {
  it("a imagem de origem realmente carrega GPS (controle do próprio teste)", async () => {
    const metadados = await sharp(await jpegComGps()).metadata();
    expect(metadados.exif).toBeDefined();
  });

  it("o resultado não carrega EXIF nenhum", async () => {
    const processada = await processarImagem(await jpegComGps());
    const metadados = await sharp(processada.bytes).metadata();

    expect(metadados.exif).toBeUndefined();
    expect(metadados.format).toBe("webp");
    expect(processada.mime).toBe("image/webp");
  });

  it("nem o GPS sobrevive nos bytes crus", async () => {
    const processada = await processarImagem(await jpegComGps());
    const cru = processada.bytes.toString("latin1");

    // Se algum bloco EXIF tivesse escapado, estes marcadores estariam la.
    expect(cru).not.toContain("Exif");
    expect(cru).not.toContain("GPS");
    expect(cru).not.toContain("ACME");
  });

  it("aceita JPEG, PNG e WebP na entrada, e devolve tudo como WebP", async () => {
    const png = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    const webp = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "#fff" },
    })
      .webp()
      .toBuffer();

    expect((await processarImagem(png)).mime).toBe("image/webp");
    expect((await processarImagem(webp)).mime).toBe("image/webp");
    expect((await processarImagem(await jpegComGps())).mime).toBe("image/webp");
  });

  it("recusa arquivo que não e imagem, mesmo com nome de imagem", async () => {
    const texto = Buffer.from("isto aqui não e uma imagem, e um txt renomeado");
    await expect(processarImagem(texto)).rejects.toBeInstanceOf(ImagemInvalida);
  });

  it("recusa GIF, que não esta na lista permitida", async () => {
    const gif = Buffer.concat([
      Buffer.from("GIF89a", "ascii"),
      Buffer.alloc(100, 0),
    ]);
    await expect(processarImagem(gif)).rejects.toBeInstanceOf(ImagemInvalida);
  });

  it("recusa acima de 5 MB", async () => {
    // Cabecalho de JPEG valido seguido de enchimento, para provar que o limite
    // e checado antes do formato importar.
    const grande = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(5 * 1024 * 1024 + 1),
    ]);
    await expect(processarImagem(grande)).rejects.toThrow(/5 MB/);
  });

  it("recusa arquivo vazio", async () => {
    await expect(processarImagem(Buffer.alloc(0))).rejects.toBeInstanceOf(ImagemInvalida);
  });

  it("reduz foto grande de celular", async () => {
    const grande = await sharp({
      create: { width: 4000, height: 3000, channels: 3, background: "#123456" },
    })
      .jpeg()
      .toBuffer();

    const metadados = await sharp((await processarImagem(grande)).bytes).metadata();
    expect(metadados.width).toBe(1600);
  });
});

describe("processarAssinatura", () => {
  it("aceita PNG e devolve PNG", async () => {
    const png = await sharp({
      create: { width: 300, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const processada = await processarAssinatura(png);
    expect(processada.mime).toBe("image/png");
    expect((await sharp(processada.bytes).metadata()).format).toBe("png");
  });

  it("recusa JPEG disfarcado de assinatura", async () => {
    const jpeg = await sharp({
      create: { width: 50, height: 50, channels: 3, background: "#fff" },
    })
      .jpeg()
      .toBuffer();

    await expect(processarAssinatura(jpeg)).rejects.toBeInstanceOf(ImagemInvalida);
  });
});

describe("bomba de descompressao", () => {
  it("PNG pequeno em bytes mas com 50+ milhoes de pixels e recusado", async () => {
    // 7100 x 7100 = 50,4 milhoes de pixels, e cor solida comprime para poucos KB.
    const enorme = await sharp({
      create: { width: 7100, height: 7100, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    expect(enorme.length).toBeLessThan(5 * 1024 * 1024);

    await expect(processarImagem(enorme)).rejects.toBeInstanceOf(ImagemInvalida);
    await expect(processarAssinatura(enorme)).rejects.toBeInstanceOf(ImagemInvalida);
  }, 30_000);
});
