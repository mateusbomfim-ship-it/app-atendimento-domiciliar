/**
 * Relatorio gerencial em PDF: os indicadores da Gestao num periodo, com as
 * tabelas por mes e por paciente. Documento do proprio profissional (contador,
 * convenio, controle pessoal), nao vai para a familia.
 *
 * Recebe tudo ja formatado: quem chama decide moeda e datas.
 */

import type { PDFPage } from "pdf-lib";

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
  type Estilo,
} from "./pdf-base";

export type DadosRelatorioGerencial = {
  profissional: { nome: string; especialidade: string; registroConselho: string };
  /** "01/01/2026 a 04/12/2026" */
  periodo: string;
  indicadores: Indicador[];
  /** Mes da data final contra o mes anterior. */
  mesAtual: { descricao: string; indicadores: Indicador[] };
  meses: { mes: string; sessoes: string; receita: string }[];
  pacientes: { nome: string; sessoes: string; receita: string }[];
  geradoEm: string;
};

/** `tendencia` pinta o detalhe: alta na cor da marca, queda em destaque. */
type Indicador = { rotulo: string; valor: string; detalhe?: string; tendencia?: "alta" | "queda" };

type Coluna = { rotulo: string; largura: number; direita?: boolean };

export async function gerarRelatorioGerencialPdf(dados: DadosRelatorioGerencial): Promise<Uint8Array> {
  const doc = await abrirDocumento(`Relatório gerencial · ${dados.periodo}`);
  const { pdf, normal, forte, limpo } = doc;

  let pagina: PDFPage = pdf.addPage([LARGURA, ALTURA]);
  // `y` e o topo do proximo elemento, em coordenadas do PDF (0 embaixo).
  let y = desenharCabecalho(doc, pagina, "Relatório gerencial", dados.periodo);

  const rotulo: Estilo = { fonte: normal, tamanho: 9, cor: COR.apagado };
  const corpo: Estilo = { fonte: normal, tamanho: 10, cor: COR.texto };
  const titulo: Estilo = { fonte: forte, tamanho: 13, cor: COR.texto };

  /** Texto numa linha, com o topo em `topo`, cortado com reticencias se passar de `max`. */
  function texto(t: string, x: number, topo: number, e: Estilo, max = UTIL) {
    let linha = limpo(t);
    while (linha.length > 1 && e.fonte.widthOfTextAtSize(linha, e.tamanho) > max) linha = `${linha.slice(0, -2)}…`;
    pagina.drawText(linha, { x, y: topo - e.tamanho, size: e.tamanho, font: e.fonte, color: e.cor });
  }
  function textoDireita(t: string, direita: number, topo: number, e: Estilo) {
    texto(t, direita - e.fonte.widthOfTextAtSize(limpo(t), e.tamanho), topo, e);
  }
  /** Quebra de pagina antes de um bloco que nao cabe. Devolve true se quebrou. */
  function garantir(altura: number): boolean {
    if (y - altura >= MARGEM + RODAPE) return false;
    pagina = pdf.addPage([LARGURA, ALTURA]);
    y = ALTURA - MARGEM;
    return true;
  }

  // --- Quem e o profissional.
  texto(dados.profissional.nome, MARGEM, y, { fonte: forte, tamanho: 12, cor: COR.texto });
  texto(
    `${dados.profissional.especialidade} · ${dados.profissional.registroConselho}`,
    MARGEM,
    y - 18,
    { fonte: normal, tamanho: 10, cor: COR.secundario },
  );
  y -= 46;

  /** Cartoes de indicador, quatro por linha. */
  function grade(indicadores: Indicador[]) {
    const porLinha = 4;
    const vao = 10;
    const larguraCaixa = (UTIL - vao * (porLinha - 1)) / porLinha;
    const alturaCaixa = 62;
    for (let i = 0; i < indicadores.length; i += porLinha) {
      garantir(alturaCaixa + vao);
      indicadores.slice(i, i + porLinha).forEach((ind, j) => {
        const x = MARGEM + j * (larguraCaixa + vao);
        pagina.drawSvgPath(caminhoArredondado(larguraCaixa, alturaCaixa, 8), { x, y, color: COR.painel });
        texto(ind.rotulo, x + 10, y - 10, rotulo, larguraCaixa - 20);
        texto(ind.valor, x + 10, y - 25, { fonte: forte, tamanho: 15, cor: COR.texto }, larguraCaixa - 20);
        if (ind.detalhe) {
          const cor = ind.tendencia === "alta" ? COR.marca : ind.tendencia === "queda" ? COR.destaque : COR.apagado;
          const fonte = ind.tendencia ? forte : normal;
          texto(ind.detalhe, x + 10, y - 46, { fonte, tamanho: 7.5, cor }, larguraCaixa - 20);
        }
      });
      y -= alturaCaixa + vao;
    }
    y -= 18;
  }

  grade(dados.indicadores);

  // --- Mes atual contra o anterior: titulo e explicacao vao junto com os cartoes.
  garantir(28 + 18 + 72);
  texto("Mês atual", MARGEM, y, titulo);
  y -= 22;
  texto(dados.mesAtual.descricao, MARGEM, y, { fonte: normal, tamanho: 10, cor: COR.secundario });
  y -= 22;
  grade(dados.mesAtual.indicadores);

  /** Tabela com cabecalho repetido a cada pagina nova. */
  function tabela(nome: string, colunas: Coluna[], linhas: string[][]) {
    const alturaLinha = 20;
    const cabecalho = () => {
      let x = MARGEM;
      for (const c of colunas) {
        if (c.direita) textoDireita(c.rotulo, x + c.largura, y, rotulo);
        else texto(c.rotulo, x, y, rotulo);
        x += c.largura;
      }
      y -= 14;
      pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 0.75, color: COR.borda });
      y -= 6;
    };

    // O titulo nunca fica sozinho no fim da pagina: vai com o cabecalho e a primeira linha.
    garantir(28 + 20 + alturaLinha);
    texto(nome, MARGEM, y, titulo);
    y -= 28;
    cabecalho();
    for (const linha of linhas) {
      if (garantir(alturaLinha)) cabecalho();
      let x = MARGEM;
      linha.forEach((celula, i) => {
        const c = colunas[i];
        if (c.direita) textoDireita(celula, x + c.largura, y - 4, corpo);
        else texto(celula, x, y - 4, corpo, c.largura - 8);
        x += c.largura;
      });
      y -= alturaLinha;
    }
    y -= 24;
  }

  const numeros: Coluna[] = [
    { rotulo: "Sessões", largura: 90, direita: true },
    { rotulo: "Receita estimada", largura: 120, direita: true },
  ];
  tabela(
    "Por mês",
    [{ rotulo: "Mês", largura: UTIL - 210 }, ...numeros],
    dados.meses.map((m) => [m.mes, m.sessoes, m.receita]),
  );
  if (dados.pacientes.length > 0) {
    tabela(
      "Por paciente",
      [{ rotulo: "Paciente", largura: UTIL - 210 }, ...numeros],
      dados.pacientes.map((p) => [p.nome, p.sessoes, p.receita]),
    );
  }

  desenharRodape(doc, `TeraLar · relatório gerado em ${dados.geradoEm} por ${dados.profissional.nome}`);
  return pdf.save();
}
