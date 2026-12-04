/**
 * O que os PDFs do TeraLar tem em comum: pagina A4, cores da marca, fonte
 * Figtree embutida, cabecalho com a logo e rodape com paginacao.
 *
 * Fonte da marca (Figtree, OFL) embutida e recortada so com os caracteres
 * usados. Caractere que a fonte nao desenha (emoji) vira "?" em vez de
 * derrubar a geracao.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import {
  LineCapStyle,
  LineJoinStyle,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setCharacterSpacing,
  setLineJoin,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib";

const SLOGAN = "A terapia que chega até o seu lar.";

export const LARGURA = 595.28; // A4
export const ALTURA = 841.89;
export const MARGEM = 48;
export const UTIL = LARGURA - 2 * MARGEM;
export const RODAPE = 40;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const COR = {
  marca: hex("#1a5450"),
  destaque: hex("#b4532a"),
  texto: hex("#14201f"),
  secundario: hex("#3f4b4a"),
  apagado: hex("#5e6968"),
  borda: hex("#dcdedb"),
  painel: hex("#f6f5f1"),
  marcaSuave: hex("#e6f0ee"),
};

export type Estilo = { fonte: PDFFont; tamanho: number; cor: RGB };

/** Troca o que a fonte nao desenha por "?", e tab por espaco. */
export function limparParaFonte(texto: string, aceitos: Set<number>): string {
  return Array.from(texto.replace(/\t/g, " "))
    .map((c) => (c === "\n" || aceitos.has(c.codePointAt(0)!) ? c : "?"))
    .join("");
}

/** Quebra em linhas que cabem na largura, respeitando as quebras do proprio texto. */
export function quebrarLinhas(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const cabe = (t: string) => fonte.widthOfTextAtSize(t, tamanho) <= largura;
  const linhas: string[] = [];
  for (const paragrafo of texto.split(/\r?\n/)) {
    let atual = "";
    for (const palavra of paragrafo.split(/ +/)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (cabe(tentativa)) {
        atual = tentativa;
        continue;
      }
      if (atual) linhas.push(atual);
      // Palavra maior que a linha inteira (URL, texto colado): corta em pedacos.
      atual = palavra;
      while (!cabe(atual) && atual.length > 1) {
        let corte = atual.length - 1;
        while (corte > 1 && !cabe(atual.slice(0, corte))) corte--;
        linhas.push(atual.slice(0, corte));
        atual = atual.slice(corte);
      }
    }
    linhas.push(atual);
  }
  return linhas;
}

let fontes: Promise<[Buffer, Buffer]> | null = null;
function carregarFontes() {
  const pasta = path.join(process.cwd(), "src", "fontes");
  return (fontes ??= Promise.all([
    readFile(path.join(pasta, "Figtree-Regular.ttf")),
    readFile(path.join(pasta, "Figtree-SemiBold.ttf")),
  ]));
}

/** Retangulo de cantos arredondados como caminho SVG, com origem no canto superior esquerdo. */
export function caminhoArredondado(largura: number, altura: number, raio: number): string {
  const r = Math.min(raio, largura / 2, altura / 2);
  return [
    `M ${r} 0 H ${largura - r} A ${r} ${r} 0 0 1 ${largura} ${r}`,
    `V ${altura - r} A ${r} ${r} 0 0 1 ${largura - r} ${altura}`,
    `H ${r} A ${r} ${r} 0 0 1 0 ${altura - r}`,
    `V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
  ].join(" ");
}

export type Documento = {
  pdf: PDFDocument;
  normal: PDFFont;
  forte: PDFFont;
  /** Texto pronto para a fonte (ver `limparParaFonte`). */
  limpo: (t: string) => string;
};

export async function abrirDocumento(titulo: string): Promise<Documento> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(titulo);
  pdf.setCreator("TeraLar");
  pdf.setProducer("TeraLar");

  const [bytesNormal, bytesForte] = await carregarFontes();
  const normal = await pdf.embedFont(bytesNormal, { subset: true });
  const forte = await pdf.embedFont(bytesForte, { subset: true });
  const aceitos = new Set(normal.getCharacterSet());
  return { pdf, normal, forte, limpo: (t) => limparParaFonte(t, aceitos) };
}

/**
 * Logo completa com slogan a esquerda, tipo do documento e subtitulo a direita,
 * e a divisoria embaixo. Devolve o `y` (topo) de onde o conteudo comeca.
 */
export function desenharCabecalho(doc: Documento, pagina: PDFPage, tipo: string, subtitulo: string): number {
  const { normal, forte, limpo } = doc;
  const y = ALTURA - MARGEM;
  const texto = (t: string, x: number, topo: number, e: Estilo) =>
    pagina.drawText(limpo(t), { x, y: topo - e.tamanho, size: e.tamanho, font: e.fonte, color: e.cor });
  const textoDireita = (t: string, topo: number, e: Estilo) =>
    texto(t, LARGURA - MARGEM - e.fonte.widthOfTextAtSize(limpo(t), e.tamanho), topo, e);

  // Mesma geometria de src/componentes/logo.tsx: caixa de 32 unidades, traco
  // 2.4 com cantos redondos, nome a 0,66 da altura da caixa, 8px de vao a cada
  // 28px de caixa e tracking-tight (-0,025em).
  const caixaLogo = 34;
  const s = caixaLogo / 32;
  const borda = 7 - 2.4 / 2; // onde o traco da casa comeca, dentro da caixa
  const xCaixa = MARGEM - borda * s; // borda visivel da casa alinhada a margem
  const topoCaixa = y + borda * s; // topo visivel do telhado em `y`
  pagina.pushOperators(pushGraphicsState(), setLineJoin(LineJoinStyle.Round));
  pagina.drawSvgPath("M7 26V15L16 7l9 8v11z", {
    x: xCaixa,
    y: topoCaixa,
    scale: s,
    borderColor: COR.marca,
    borderWidth: 2.4,
  });
  pagina.drawSvgPath("M10.5 22l3.5-3.5 2.5 2 5-5", {
    x: xCaixa,
    y: topoCaixa,
    scale: s,
    borderColor: COR.destaque,
    borderWidth: 2.4,
    borderLineCap: LineCapStyle.Round,
  });
  pagina.pushOperators(popGraphicsState());

  const tamanhoPalavra = Math.round(caixaLogo * (18.4 / 28));
  const tracking = -0.025 * tamanhoPalavra;
  const xPalavra = xCaixa + caixaLogo + caixaLogo * (8 / 28);
  // Altura de maiuscula da Figtree e 0,7em: centrada no meio da caixa, como o items-center da tela.
  const linhaBase = topoCaixa - caixaLogo / 2 - 0.35 * tamanhoPalavra;
  const larguraTera = forte.widthOfTextAtSize("Tera", tamanhoPalavra) + 4 * tracking;
  pagina.pushOperators(pushGraphicsState(), setCharacterSpacing(tracking));
  pagina.drawText("Tera", { x: xPalavra, y: linhaBase, size: tamanhoPalavra, font: forte, color: COR.texto });
  pagina.drawText("Lar", { x: xPalavra + larguraTera, y: linhaBase, size: tamanhoPalavra, font: forte, color: COR.marca });
  pagina.pushOperators(popGraphicsState());

  const baseCasa = topoCaixa - (26 + 2.4 / 2) * s;
  texto(SLOGAN, MARGEM, baseCasa - 10, { fonte: normal, tamanho: 9.5, cor: COR.secundario });

  textoDireita(tipo, y - 6, { fonte: forte, tamanho: 14, cor: COR.texto });
  textoDireita(subtitulo, y - 26, { fonte: normal, tamanho: 10, cor: COR.secundario });

  const divisoria = baseCasa - 10 - 9.5 - 16;
  pagina.drawLine({ start: { x: MARGEM, y: divisoria }, end: { x: LARGURA - MARGEM, y: divisoria }, thickness: 0.75, color: COR.borda });
  return divisoria - 20;
}

/** Rodape em todas as paginas: texto a esquerda e "Pagina i de n" a direita. */
export function desenharRodape(doc: Documento, esquerda: string) {
  const paginas = doc.pdf.getPages();
  const rodape: Estilo = { fonte: doc.normal, tamanho: 8.5, cor: COR.apagado };
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: MARGEM, y: MARGEM + 16 }, end: { x: LARGURA - MARGEM, y: MARGEM + 16 }, thickness: 0.75, color: COR.borda });
    p.drawText(doc.limpo(esquerda), { x: MARGEM, y: MARGEM, size: rodape.tamanho, font: rodape.fonte, color: rodape.cor });
    const direita = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(direita, {
      x: LARGURA - MARGEM - rodape.fonte.widthOfTextAtSize(direita, rodape.tamanho),
      y: MARGEM,
      size: rodape.tamanho,
      font: rodape.fonte,
      color: rodape.cor,
    });
  });
}
