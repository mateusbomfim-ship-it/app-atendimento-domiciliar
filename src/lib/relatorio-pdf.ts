/**
 * Relatorio de uma sessao em PDF, para o profissional entregar a familia.
 *
 * Quem atendeu, a data (sem horario nem duracao, para nao confundir a
 * familia), o registro do atendimento, as orientacoes, as fotos (so com autorizacao de imagem vigente — quem chama filtra) e as
 * assinaturas dos responsaveis. Decisao do produto: o PDF sai pelo WhatsApp,
 * entao fotos e assinaturas deixam o sistema por escolha do profissional.
 */

import type { PDFPage, RGB } from "pdf-lib";

import {
  ALTURA,
  COR,
  LARGURA,
  MARGEM,
  RODAPE,
  UTIL,
  abrirDocumento,
  caminhoArredondado,
  desenharCabecalho,
  desenharRodape,
  quebrarLinhas,
  type Estilo,
} from "./pdf-base";

export type DadosRelatorio = {
  profissional: { nome: string; especialidade: string; registroConselho: string };
  paciente: string;
  /** "2 de dezembro de 2026" */
  dataExtenso: string;
  /** "02/12/2026" */
  data: string;
  observacao: string | null;
  orientacaoCasa: string | null;
  /** JPEG ja convertido. */
  fotos: { bytes: Uint8Array; legenda: string | null }[];
  /** PNG da assinatura; `quando` ja formatado. */
  assinaturas: { bytes: Uint8Array; nome: string; quando: string }[];
  geradoEm: string;
};

export async function gerarRelatorioPdf(dados: DadosRelatorio): Promise<Uint8Array> {
  const doc = await abrirDocumento(`Relatório de sessão · ${dados.data}`);
  const { pdf, normal, forte, limpo } = doc;

  let pagina: PDFPage = pdf.addPage([LARGURA, ALTURA]);
  // `y` e o topo do proximo elemento, em coordenadas do PDF (0 embaixo).
  let y = desenharCabecalho(doc, pagina, "Relatório de sessão", dados.dataExtenso);

  const entrelinha = (e: Estilo) => Math.round(e.tamanho * 1.45);

  /** Texto numa linha, com o topo em `topo`. */
  function texto(t: string, x: number, topo: number, e: Estilo) {
    pagina.drawText(limpo(t), { x, y: topo - e.tamanho, size: e.tamanho, font: e.fonte, color: e.cor });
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
      linhas: [`Atendimento em ${dados.data}`],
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

  /** Titulo e texto corrido, que pode atravessar paginas linha a linha. */
  function secaoCorrida(nome: string, conteudo: string) {
    const altTexto = alturaParagrafo(conteudo, UTIL, corpo);
    garantir(Math.min(altTexto, 120) + 28);
    texto(nome, MARGEM, y, titulo);
    y -= 24;
    for (const linha of quebrarLinhas(limpo(conteudo), corpo.fonte, corpo.tamanho, UTIL)) {
      garantir(entrelinha(corpo));
      texto(linha, MARGEM, y, corpo);
      y -= entrelinha(corpo);
    }
    y -= 24;
  }

  // --- Registro de atendimento em destaque, na caixa verde.
  if (dados.observacao) {
    const altura = alturaParagrafo(dados.observacao, UTIL - 40, corpo) + 56;
    // A caixa nunca e partida: registro maior que uma pagina sai como texto corrido.
    if (altura + 24 <= ALTURA - 2 * MARGEM - RODAPE) {
      garantir(altura + 24);
      caixa(MARGEM, y, UTIL, altura, 10, COR.marcaSuave);
      texto("Registro de Atendimento", MARGEM + 20, y - 18, { fonte: forte, tamanho: 12, cor: COR.marca });
      paragrafo(dados.observacao, MARGEM + 20, y - 40, UTIL - 40, corpo);
      y -= altura + 24;
    } else {
      secaoCorrida("Registro de Atendimento", dados.observacao);
    }
  }

  // --- Orientacoes para a familia: o que fazer ate a proxima visita.
  if (dados.orientacaoCasa) secaoCorrida("Orientações para família", dados.orientacaoCasa);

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

  desenharRodape(doc, `TeraLar · relatório gerado em ${dados.geradoEm} por ${dados.profissional.nome}`);

  return pdf.save();
}
