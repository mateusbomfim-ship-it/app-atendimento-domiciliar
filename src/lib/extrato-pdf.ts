/**
 * Extrato mensal de atendimentos, para a familia se organizar.
 *
 * So datas, valor de cada sessao e total. Nao e cobranca (fora de escopo no
 * CLAUDE.md): sem vencimento, sem dados de pagamento, sem status de pago. Nada
 * clinico: registro, orientacoes e fotos ficam no relatorio de cada sessao.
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

export type DadosExtrato = {
  profissional: { nome: string; especialidade: string; registroConselho: string };
  paciente: string;
  /** "novembro de 2026" */
  mes: string;
  /** Valor ja formatado, ou "—" sem valor definido. */
  sessoes: { data: string; valor: string }[];
  /** "8 sessões" e "R$ 1.440,00" */
  total: { sessoes: string; valor: string };
  geradoEm: string;
};

export async function gerarExtratoPdf(dados: DadosExtrato): Promise<Uint8Array> {
  const doc = await abrirDocumento(`Extrato de atendimentos · ${dados.mes}`);
  const { pdf, normal, forte, limpo } = doc;

  let pagina: PDFPage = pdf.addPage([LARGURA, ALTURA]);
  // `y` e o topo do proximo elemento, em coordenadas do PDF (0 embaixo).
  let y = desenharCabecalho(doc, pagina, "Extrato de atendimentos", dados.mes);

  const rotulo: Estilo = { fonte: normal, tamanho: 9, cor: COR.apagado };
  const corpo: Estilo = { fonte: normal, tamanho: 10.5, cor: COR.texto };
  const secundario: Estilo = { fonte: normal, tamanho: 10, cor: COR.secundario };

  function texto(t: string, x: number, topo: number, e: Estilo) {
    pagina.drawText(limpo(t), { x, y: topo - e.tamanho, size: e.tamanho, font: e.fonte, color: e.cor });
  }
  function textoDireita(t: string, direita: number, topo: number, e: Estilo) {
    texto(t, direita - e.fonte.widthOfTextAtSize(limpo(t), e.tamanho), topo, e);
  }
  function caixa(x: number, topo: number, larg: number, alt: number, cor = COR.painel) {
    pagina.drawSvgPath(caminhoArredondado(larg, alt, 8), { x, y: topo, color: cor });
  }
  /** Quebra de pagina antes de um bloco que nao cabe. Devolve true se quebrou. */
  function garantir(altura: number): boolean {
    if (y - altura >= MARGEM + RODAPE) return false;
    pagina = pdf.addPage([LARGURA, ALTURA]);
    y = ALTURA - MARGEM;
    return true;
  }

  // --- Quem atendeu e quem foi atendido, lado a lado (mesmo bloco do relatorio de sessao).
  const coluna = (UTIL - 16) / 2;
  const altBloco = 74;
  [
    { rotulo: "Profissional", nome: dados.profissional.nome, linha: `${dados.profissional.especialidade} · ${dados.profissional.registroConselho}` },
    { rotulo: "Paciente", nome: dados.paciente, linha: `Atendimentos de ${dados.mes}` },
  ].forEach((b, i) => {
    const x = MARGEM + i * (coluna + 16);
    caixa(x, y, coluna, altBloco);
    texto(b.rotulo, x + 16, y - 14, rotulo);
    texto(b.nome, x + 16, y - 30, { fonte: forte, tamanho: 12, cor: COR.texto });
    texto(b.linha, x + 16, y - 50, secundario);
  });
  y -= altBloco + 28;

  // --- Total em destaque, antes da lista: e o que a familia procura primeiro.
  const altTotal = 64;
  caixa(MARGEM, y, UTIL, altTotal, COR.marcaSuave);
  texto("Sessões realizadas", MARGEM + 20, y - 14, { ...rotulo, cor: COR.marca });
  texto(dados.total.sessoes, MARGEM + 20, y - 30, { fonte: forte, tamanho: 18, cor: COR.texto });
  textoDireita("Valor total", LARGURA - MARGEM - 20, y - 14, { ...rotulo, cor: COR.marca });
  textoDireita(dados.total.valor, LARGURA - MARGEM - 20, y - 30, { fonte: forte, tamanho: 18, cor: COR.texto });
  y -= altTotal + 28;

  // --- Datas atendidas, com cabecalho repetido a cada pagina nova.
  const alturaLinha = 22;
  const cabecalho = () => {
    texto("Data do atendimento", MARGEM, y, rotulo);
    textoDireita("Valor", LARGURA - MARGEM, y, rotulo);
    y -= 14;
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 0.75, color: COR.borda });
    y -= 8;
  };
  garantir(20 + alturaLinha);
  cabecalho();
  for (const s of dados.sessoes) {
    if (garantir(alturaLinha)) cabecalho();
    texto(s.data, MARGEM, y - 2, corpo);
    textoDireita(s.valor, LARGURA - MARGEM, y - 2, corpo);
    y -= alturaLinha;
  }

  // --- Natureza do documento.
  garantir(40);
  y -= 16;
  texto(
    "Documento informativo dos atendimentos realizados no mês. Não é cobrança.",
    MARGEM,
    y,
    { fonte: normal, tamanho: 9, cor: COR.apagado },
  );

  desenharRodape(doc, `TeraLar · extrato gerado em ${dados.geradoEm} por ${dados.profissional.nome}`);
  return pdf.save();
}
