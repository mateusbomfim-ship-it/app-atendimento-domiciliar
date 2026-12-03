/**
 * Relatorio de uma sessao em PDF, para o profissional entregar a familia.
 *
 * Relatorio completo: quem atendeu, quando, o que foi medido, as orientacoes,
 * as fotos (so com autorizacao de imagem vigente — quem chama filtra) e as
 * assinaturas dos responsaveis. Decisao do produto: o PDF sai pelo WhatsApp,
 * entao fotos e assinaturas deixam o sistema por escolha do profissional.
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

export type ObjetivoRelatorio = {
  descricao: string;
  /** Ja formatado: "3", "60%", "Sim". */
  resultado: string;
  meta: string | null;
  /** Pontas da escala para a barra; null em sim/nao, que nao tem barra. */
  minimo: string | null;
  maximo: string | null;
  /** Posicao do resultado e da meta na escala, de 0 a 1. */
  progresso: number | null;
  posicaoMeta: number | null;
  atingiu: boolean;
  nota: string | null;
};

export type DadosRelatorio = {
  profissional: { nome: string; especialidade: string; registroConselho: string };
  paciente: string;
  /** "2 de dezembro de 2026" */
  dataExtenso: string;
  /** "02/12/2026" */
  data: string;
  entrada: string;
  saida: string;
  duracao: string;
  objetivos: ObjetivoRelatorio[];
  observacao: string | null;
  orientacaoCasa: string | null;
  /** JPEG ja convertido. */
  fotos: { bytes: Uint8Array; legenda: string | null }[];
  /** PNG da assinatura; `quando` ja formatado. */
  assinaturas: { bytes: Uint8Array; nome: string; quando: string }[];
  geradoEm: string;
};

const SLOGAN = "A terapia que chega até o seu lar.";

const LARGURA = 595.28; // A4
const ALTURA = 841.89;
const MARGEM = 48;
const UTIL = LARGURA - 2 * MARGEM;
const RODAPE = 40;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const COR = {
  marca: hex("#1a5450"),
  destaque: hex("#b4532a"),
  texto: hex("#14201f"),
  secundario: hex("#3f4b4a"),
  apagado: hex("#5e6968"),
  borda: hex("#dcdedb"),
  trilho: hex("#e9e9e4"),
  painel: hex("#f6f5f1"),
  marcaSuave: hex("#e6f0ee"),
};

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
function caminhoArredondado(largura: number, altura: number, raio: number): string {
  const r = Math.min(raio, largura / 2, altura / 2);
  return [
    `M ${r} 0 H ${largura - r} A ${r} ${r} 0 0 1 ${largura} ${r}`,
    `V ${altura - r} A ${r} ${r} 0 0 1 ${largura - r} ${altura}`,
    `H ${r} A ${r} ${r} 0 0 1 0 ${altura - r}`,
    `V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
  ].join(" ");
}

type Estilo = { fonte: PDFFont; tamanho: number; cor: RGB };

export async function gerarRelatorioPdf(dados: DadosRelatorio): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Relatório de sessão · ${dados.data}`);
  pdf.setCreator("TeraLar");
  pdf.setProducer("TeraLar");

  const [bytesNormal, bytesForte] = await carregarFontes();
  const normal = await pdf.embedFont(bytesNormal, { subset: true });
  const forte = await pdf.embedFont(bytesForte, { subset: true });
  const aceitos = new Set(normal.getCharacterSet());
  const limpo = (t: string) => limparParaFonte(t, aceitos);

  let pagina: PDFPage = pdf.addPage([LARGURA, ALTURA]);
  // `y` e o topo do proximo elemento, em coordenadas do PDF (0 embaixo).
  let y = ALTURA - MARGEM;

  const largura = (t: string, e: Estilo) => e.fonte.widthOfTextAtSize(t, e.tamanho);
  const entrelinha = (e: Estilo) => Math.round(e.tamanho * 1.45);

  /** Texto numa linha, com o topo em `topo`. */
  function texto(t: string, x: number, topo: number, e: Estilo) {
    pagina.drawText(limpo(t), { x, y: topo - e.tamanho, size: e.tamanho, font: e.fonte, color: e.cor });
  }
  function textoDireita(t: string, direita: number, topo: number, e: Estilo) {
    texto(t, direita - largura(limpo(t), e), topo, e);
  }
  /** Paragrafo quebrado na largura; devolve a altura usada. */
  function paragrafo(t: string, x: number, topo: number, larg: number, e: Estilo): number {
    const linhas = quebrarLinhas(limpo(t), e.fonte, e.tamanho, larg);
    linhas.forEach((linha, i) => texto(linha, x, topo - i * entrelinha(e), e));
    return linhas.length * entrelinha(e);
  }
  function alturaParagrafo(t: string, larg: number, e: Estilo): number {
    return quebrarLinhas(limpo(t), e.fonte, e.tamanho, larg).length * entrelinha(e);
  }
  function caixa(x: number, topo: number, larg: number, alt: number, raio: number, cor: RGB, borda?: RGB) {
    pagina.drawSvgPath(caminhoArredondado(larg, alt, raio), {
      x,
      y: topo,
      color: cor,
      ...(borda ? { borderColor: borda, borderWidth: 0.75 } : {}),
    });
  }
  function divisoria(topo: number) {
    pagina.drawLine({ start: { x: MARGEM, y: topo }, end: { x: LARGURA - MARGEM, y: topo }, thickness: 0.75, color: COR.borda });
  }
  /** Quebra de pagina antes de um bloco que nao cabe; o bloco nunca e partido. */
  function garantir(altura: number) {
    if (y - altura >= MARGEM + RODAPE) return;
    pagina = pdf.addPage([LARGURA, ALTURA]);
    y = ALTURA - MARGEM;
  }

  const rotulo: Estilo = { fonte: normal, tamanho: 9, cor: COR.apagado };
  const corpo: Estilo = { fonte: normal, tamanho: 10.5, cor: COR.texto };
  const corpoSecundario: Estilo = { fonte: normal, tamanho: 10, cor: COR.secundario };
  const titulo: Estilo = { fonte: forte, tamanho: 13, cor: COR.texto };

  // --- Cabecalho: logo completa com slogan, e o tipo de documento a direita.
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

  const palavra: Estilo = { fonte: forte, tamanho: Math.round(caixaLogo * (18.4 / 28)), cor: COR.texto };
  const tracking = -0.025 * palavra.tamanho;
  const xPalavra = xCaixa + caixaLogo + caixaLogo * (8 / 28);
  // Altura de maiuscula da Figtree e 0,7em: centrada no meio da caixa, como o items-center da tela.
  const linhaBase = topoCaixa - caixaLogo / 2 - 0.35 * palavra.tamanho;
  const larguraTera = largura("Tera", palavra) + 4 * tracking;
  pagina.pushOperators(pushGraphicsState(), setCharacterSpacing(tracking));
  pagina.drawText("Tera", { x: xPalavra, y: linhaBase, size: palavra.tamanho, font: forte, color: COR.texto });
  pagina.drawText("Lar", { x: xPalavra + larguraTera, y: linhaBase, size: palavra.tamanho, font: forte, color: COR.marca });
  pagina.pushOperators(popGraphicsState());

  const baseCasa = topoCaixa - (26 + 2.4 / 2) * s;
  texto(SLOGAN, MARGEM, baseCasa - 10, { fonte: normal, tamanho: 9.5, cor: COR.secundario });

  textoDireita("Relatório de sessão", LARGURA - MARGEM, y - 6, { fonte: forte, tamanho: 14, cor: COR.texto });
  textoDireita(dados.dataExtenso, LARGURA - MARGEM, y - 26, corpoSecundario);

  y = baseCasa - 10 - 9.5 - 16;
  divisoria(y);
  y -= 20;

  // --- Quem atendeu e quem foi atendido, lado a lado.
  const coluna = (UTIL - 16) / 2;
  const blocos: { rotulo: string; nome: string; linhas: string[] }[] = [
    {
      rotulo: "Profissional",
      nome: dados.profissional.nome,
      linhas: [dados.profissional.especialidade, dados.profissional.registroConselho],
    },
    {
      rotulo: "Paciente",
      nome: dados.paciente,
      linhas: [`Atendimento em ${dados.data}`, `${dados.entrada} às ${dados.saida} · ${dados.duracao}`],
    },
  ];
  const altBloco = 88;
  blocos.forEach((b, i) => {
    const x = MARGEM + i * (coluna + 16);
    caixa(x, y, coluna, altBloco, 8, COR.painel);
    texto(b.rotulo, x + 16, y - 14, rotulo);
    texto(b.nome, x + 16, y - 30, { fonte: forte, tamanho: 12, cor: COR.texto });
    b.linhas.forEach((l, j) => texto(l, x + 16, y - 50 - j * 15, corpoSecundario));
  });
  y -= altBloco + 28;

  // --- Objetivos: barra na escala do objetivo, com a meta marcada.
  garantir(60);
  texto("Objetivos trabalhados", MARGEM, y, titulo);
  const qtd = dados.objetivos.length;
  textoDireita(`${qtd} ${qtd === 1 ? "objetivo medido" : "objetivos medidos"}`, LARGURA - MARGEM, y - 2, rotulo);
  y -= 28;

  if (qtd === 0) {
    texto("Nenhum objetivo medido nesta sessão.", MARGEM, y, corpoSecundario);
    y -= 24;
  }

  const larguraDescricao = UTIL - 128;
  const descricao: Estilo = { fonte: forte, tamanho: 11, cor: COR.texto };
  const notaEstilo: Estilo = { fonte: normal, tamanho: 10, cor: COR.secundario };
  dados.objetivos.forEach((o, i) => {
    const temBarra = o.progresso !== null;
    const altDescricao = alturaParagrafo(o.descricao, larguraDescricao, descricao);
    const altNota = o.nota ? alturaParagrafo(o.nota, UTIL, notaEstilo) + 8 : 0;
    const altura = Math.max(altDescricao + 18, 40) + (temBarra ? 36 : 0) + altNota;
    garantir(altura + 20);

    // Resultado em destaque a direita: "3 de 5", "60% de 80%", "Sim".
    const grande: Estilo = { fonte: forte, tamanho: 20, cor: COR.marca };
    const deMeta = o.meta ? ` de ${o.meta}` : "";
    const pequeno: Estilo = { fonte: normal, tamanho: 11, cor: COR.secundario };
    textoDireita(deMeta, LARGURA - MARGEM, y - 8, pequeno);
    textoDireita(o.resultado, LARGURA - MARGEM - largura(limpo(deMeta), pequeno), y, grande);
    textoDireita(o.atingiu ? "Meta atingida" : "Em progresso", LARGURA - MARGEM, y - 26, {
      ...rotulo,
      cor: o.atingiu ? COR.marca : COR.apagado,
    });

    paragrafo(o.descricao, MARGEM, y, larguraDescricao, descricao);
    let topo = y - Math.max(altDescricao + 18, 40);

    if (temBarra) {
      const altBarra = 6;
      const topoBarra = topo - 4;
      caixa(MARGEM, topoBarra, UTIL, altBarra, 3, COR.trilho);
      const preenchido = Math.max(altBarra, UTIL * o.progresso!);
      caixa(MARGEM, topoBarra, preenchido, altBarra, 3, COR.marca);
      // Rotulo da meta centrado na marca, dentro da largura; a ponta da escala
      // que ele cobriria some, ja que "meta 5" diz o mesmo que "5".
      let xRotuloMeta: number | null = null;
      let largRotuloMeta = 0;
      const marcaMeta = o.meta ? `meta ${o.meta}` : "";
      if (o.posicaoMeta !== null) {
        // A meta e marcada com a linha de evolucao da logo, em terracota.
        const xMeta = Math.min(Math.max(MARGEM + UTIL * o.posicaoMeta, MARGEM + 2), LARGURA - MARGEM - 2);
        pagina.drawLine({
          start: { x: xMeta, y: topoBarra + 4 },
          end: { x: xMeta, y: topoBarra - altBarra - 4 },
          thickness: 2,
          color: COR.destaque,
          lineCap: LineCapStyle.Round,
        });
        if (marcaMeta) {
          largRotuloMeta = largura(marcaMeta, rotulo);
          xRotuloMeta = Math.min(Math.max(xMeta - largRotuloMeta / 2, MARGEM), LARGURA - MARGEM - largRotuloMeta);
        }
      }
      const folga = 8;
      const cobreMinimo = xRotuloMeta !== null && xRotuloMeta < MARGEM + largura(o.minimo!, rotulo) + folga;
      const cobreMaximo =
        xRotuloMeta !== null && xRotuloMeta + largRotuloMeta > LARGURA - MARGEM - largura(o.maximo!, rotulo) - folga;
      if (!cobreMinimo) texto(o.minimo!, MARGEM, topoBarra - 14, rotulo);
      if (!cobreMaximo) textoDireita(o.maximo!, LARGURA - MARGEM, topoBarra - 14, rotulo);
      if (xRotuloMeta !== null) texto(marcaMeta, xRotuloMeta, topoBarra - 14, { ...rotulo, cor: COR.destaque });
      topo -= 36;
    }

    if (o.nota) topo -= paragrafo(o.nota, MARGEM, topo, UTIL, notaEstilo) + 8;

    y = topo - 4;
    if (i < qtd - 1) {
      divisoria(y);
      y -= 16;
    }
  });
  y -= 24;

  // --- Orientacao para casa: o que a familia faz ate a proxima visita.
  if (dados.orientacaoCasa) {
    const altTexto = alturaParagrafo(dados.orientacaoCasa, UTIL - 40, corpo);
    const altura = altTexto + 56;
    garantir(altura + 24);
    caixa(MARGEM, y, UTIL, altura, 10, COR.marcaSuave);
    texto("Orientação para casa", MARGEM + 20, y - 18, { fonte: forte, tamanho: 12, cor: COR.marca });
    paragrafo(dados.orientacaoCasa, MARGEM + 20, y - 40, UTIL - 40, corpo);
    y -= altura + 24;
  }

  if (dados.observacao) {
    const altTexto = alturaParagrafo(dados.observacao, UTIL, corpo);
    garantir(Math.min(altTexto, 120) + 28);
    texto("Observação da sessão", MARGEM, y, titulo);
    y -= 24;
    // Observacao longa pode atravessar paginas, linha a linha.
    for (const linha of quebrarLinhas(limpo(dados.observacao), corpo.fonte, corpo.tamanho, UTIL)) {
      garantir(entrelinha(corpo));
      texto(linha, MARGEM, y, corpo);
      y -= entrelinha(corpo);
    }
    y -= 24;
  }

  // --- Fotos, duas por linha, com a legenda embaixo.
  if (dados.fotos.length > 0) {
    const larguraCelula = (UTIL - 16) / 2;
    const alturaMaxima = 200;
    const fotos = await Promise.all(
      dados.fotos.map(async (f) => {
        const imagem = await pdf.embedJpg(f.bytes);
        const escala = Math.min(larguraCelula / imagem.width, alturaMaxima / imagem.height, 1);
        return { imagem, larg: imagem.width * escala, alt: imagem.height * escala, legenda: f.legenda };
      }),
    );
    for (let i = 0; i < fotos.length; i += 2) {
      const linha = fotos.slice(i, i + 2);
      const altLegenda = Math.max(
        ...linha.map((f) => (f.legenda ? alturaParagrafo(f.legenda, larguraCelula, corpoSecundario) + 6 : 0)),
      );
      const altLinha = Math.max(...linha.map((f) => f.alt)) + altLegenda;
      // O titulo nunca fica sozinho no fim da pagina: vai junto com a primeira linha.
      garantir(altLinha + (i === 0 ? 28 : 0) + 16);
      if (i === 0) {
        texto("Registro fotográfico", MARGEM, y, titulo);
        y -= 28;
      }
      linha.forEach((f, j) => {
        const x = MARGEM + j * (larguraCelula + 16);
        pagina.drawImage(f.imagem, { x, y: y - f.alt, width: f.larg, height: f.alt });
        if (f.legenda) paragrafo(f.legenda, x, y - f.alt - 6, larguraCelula, corpoSecundario);
      });
      y -= altLinha + 16;
    }
    y -= 8;
  }

  // --- Assinaturas dos responsaveis, no fim, como atesto da visita.
  if (dados.assinaturas.length > 0) {
    const larguraAssinatura = 220;
    const alturaAssinatura = 80;
    for (const [i, a] of dados.assinaturas.entries()) {
      const imagem = await pdf.embedPng(a.bytes);
      const escala = Math.min(larguraAssinatura / imagem.width, alturaAssinatura / imagem.height, 1);
      const altBloco = alturaAssinatura + 4 + 34 + 16;
      garantir(altBloco + (i === 0 ? 28 : 0));
      if (i === 0) {
        texto(dados.assinaturas.length === 1 ? "Assinatura do responsável" : "Assinaturas dos responsáveis", MARGEM, y, titulo);
        y -= 28;
      }
      const alt = imagem.height * escala;
      // Traco assentado na linha, como numa assinatura em papel.
      pagina.drawImage(imagem, { x: MARGEM, y: y - alturaAssinatura, width: imagem.width * escala, height: alt });
      y -= alturaAssinatura + 4;
      pagina.drawLine({ start: { x: MARGEM, y }, end: { x: MARGEM + larguraAssinatura, y }, thickness: 0.75, color: COR.secundario });
      texto(a.nome, MARGEM, y - 6, { fonte: forte, tamanho: 10.5, cor: COR.texto });
      texto(`Assinado em ${a.quando}`, MARGEM, y - 22, rotulo);
      y -= 34 + 16; // vao ate a proxima assinatura
    }
  }

  // --- Rodape em todas as paginas.
  const paginas = pdf.getPages();
  const rodape: Estilo = { fonte: normal, tamanho: 8.5, cor: COR.apagado };
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: MARGEM, y: MARGEM + 16 }, end: { x: LARGURA - MARGEM, y: MARGEM + 16 }, thickness: 0.75, color: COR.borda });
    const esquerda = limpo(`TeraLar · relatório gerado em ${dados.geradoEm} por ${dados.profissional.nome}`);
    p.drawText(esquerda, { x: MARGEM, y: MARGEM, size: rodape.tamanho, font: rodape.fonte, color: rodape.cor });
    const direita = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(direita, {
      x: LARGURA - MARGEM - largura(direita, rodape),
      y: MARGEM,
      size: rodape.tamanho,
      font: rodape.fonte,
      color: rodape.cor,
    });
  });

  return pdf.save();
}
