import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { limparParaFonte, quebrarLinhas } from "./pdf-base";
import { gerarExtratoPdf } from "./extrato-pdf";
import { gerarRelatorioGerencialPdf } from "./relatorio-gerencial-pdf";
import { gerarRelatorioPdf, type DadosRelatorio } from "./relatorio-pdf";

const base: DadosRelatorio = {
  profissional: { nome: "Ana Lúcia", especialidade: "Terapeuta ocupacional", registroConselho: "CREFITO-3 1-TO" },
  paciente: "João Conceição",
  dataExtenso: "2 de dezembro de 2026",
  data: "02/12/2026",
  observacao: "Atenção à postura; ótima evolução.",
  orientacaoCasa: "Repetir o exercício 3x por semana.",
  fotos: [],
  assinaturas: [],
  geradoEm: "02/12/2026",
};

describe("relatorio em PDF", () => {
  it("gera um PDF valido com acento e cedilha", async () => {
    const bytes = await gerarRelatorioPdf(base);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it("texto longo quebra em mais paginas e emoji nao derruba a geracao", async () => {
    const longo = "Paciente colaborativo 👍 → ".repeat(400);
    const bytes = await gerarRelatorioPdf({ ...base, observacao: longo });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });

  it("embute fotos e assinaturas, quebrando pagina sem partir bloco", async () => {
    const cor = (largura: number, altura: number) =>
      sharp({ create: { width: largura, height: altura, channels: 3, background: "#1a5450" } });
    const foto = await cor(800, 600).jpeg().toBuffer();
    const retrato = await cor(600, 900).jpeg().toBuffer();
    const assinatura = await cor(600, 200).png().toBuffer();
    const bytes = await gerarRelatorioPdf({
      ...base,
      fotos: [foto, retrato, foto, retrato, foto, foto].map((b, i) => ({ bytes: b, legenda: i % 2 ? null : "Treino de pinça" })),
      assinaturas: [
        { bytes: assinatura, nome: "Maria Conceição", quando: "02/12/2026 às 09:50" },
        { bytes: assinatura, nome: "José", quando: "02/12/2026 às 09:51" },
      ],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("troca o que a fonte nao desenha por ?", () => {
    const aceitos = new Set(Array.from("ação ", (c) => c.codePointAt(0)!));
    expect(limparParaFonte("ação 👍", aceitos)).toBe("ação ?");
  });

  it("nenhuma linha passa da largura, nem palavra gigante", async () => {
    const fonte = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const linhas = quebrarLinhas(`curta ${"x".repeat(300)}\nsegunda`, fonte, 11, 200);
    expect(linhas.length).toBeGreaterThan(3);
    for (const linha of linhas) expect(fonte.widthOfTextAtSize(linha, 11)).toBeLessThanOrEqual(200);
    expect(linhas.at(-1)).toBe("segunda");
  });
});

describe("relatorio gerencial em PDF", () => {
  it("quebra pagina com muitos pacientes e corta nome longo", async () => {
    const bytes = await gerarRelatorioGerencialPdf({
      profissional: base.profissional,
      periodo: "01/01/2026 a 04/12/2026",
      indicadores: Array.from({ length: 8 }, (_, i) => ({ rotulo: `Indicador ${i}`, valor: "R$ 1.500,00", detalhe: "detalhe" })),
      mesAtual: {
        descricao: "Dezembro até o dia 4, comparado ao mesmo trecho de novembro.",
        indicadores: [
          { rotulo: "Sessões", valor: "4", detalhe: "+33% vs nov", tendencia: "alta" },
          { rotulo: "Receita", valor: "R$ 680,00", detalhe: "−5% vs nov", tendencia: "queda" },
          { rotulo: "Valor médio", valor: "R$ 170,00", detalhe: "sem base em nov" },
        ],
      },
      meses: [{ mes: "janeiro de 2026", sessoes: "4", receita: "R$ 600,00" }],
      pacientes: Array.from({ length: 60 }, (_, i) => ({
        nome: `Paciente ${i} ${"com nome muito comprido ".repeat(i === 0 ? 10 : 0)}`,
        sessoes: "3",
        receita: "R$ 450,00",
      })),
      geradoEm: "04/12/2026",
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
});

describe("extrato em PDF", () => {
  const extrato = {
    profissional: base.profissional,
    paciente: "Helena Martins Costa",
    mes: "novembro de 2026",
    total: { sessoes: "2 sessões", valor: "R$ 180,00" },
    geradoEm: "04/12/2026",
  };

  it("gera uma pagina com sessao sem valor", async () => {
    const bytes = await gerarExtratoPdf({
      ...extrato,
      sessoes: [
        { data: "03/11/2026", valor: "R$ 180,00" },
        { data: "06/11/2026", valor: "—" },
      ],
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it("lista longa quebra pagina", async () => {
    const sessoes = Array.from({ length: 40 }, () => ({ data: "03/11/2026", valor: "R$ 180,00" }));
    const bytes = await gerarExtratoPdf({ ...extrato, sessoes });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });
});
