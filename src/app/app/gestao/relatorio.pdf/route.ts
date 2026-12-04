import * as gestao from "@/dados/gestao";
import * as dadosProfissional from "@/dados/profissional";
import { formatarData, formatarMoeda } from "@/lib/formato";
import { cartoesDoMes, descreverComparacao, mesAnteriorCurto } from "@/lib/comparacao-mes";
import { dataCurta, lerPeriodo, mesesComparados } from "@/lib/periodo";
import { gerarRelatorioGerencialPdf } from "@/lib/relatorio-gerencial-pdf";
import { exigirProfissional } from "@/lib/sessao-login";
import { ESPECIALIDADES } from "@/lib/validacao";

/** PDF dos indicadores da Gestao no periodo. Gerado a cada pedido, nunca guardado. */
export async function GET(requisicao: Request) {
  const autenticado = await exigirProfissional();
  const busca = new URL(requisicao.url).searchParams;
  const { periodo } = lerPeriodo({ de: busca.get("de"), ate: busca.get("ate") });

  const comparacao = mesesComparados(periodo.ate);
  const mesAnt = mesAnteriorCurto(comparacao);
  const [profissional, resumo, meses, pacientes, carteira, mesAtual, mesAnterior] = await Promise.all([
    dadosProfissional.buscarPorId(autenticado.id),
    gestao.resumoAtendimentos(autenticado.id, periodo),
    gestao.porMes(autenticado.id, periodo),
    gestao.porPaciente(autenticado.id, periodo),
    gestao.carteira(autenticado.id, periodo),
    gestao.resumoAtendimentos(autenticado.id, comparacao.atual),
    gestao.resumoAtendimentos(autenticado.id, comparacao.anterior),
  ]);
  if (!profissional) return new Response(null, { status: 404 });

  const media =
    resumo.pacientesAtendidos === 0
      ? "—"
      : (resumo.sessoes / resumo.pacientesAtendidos).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  const pdf = await gerarRelatorioGerencialPdf({
    profissional: {
      nome: profissional.nome,
      especialidade:
        profissional.especialidade === "outro" && profissional.especialidadeOutra
          ? profissional.especialidadeOutra
          : ESPECIALIDADES[profissional.especialidade],
      registroConselho: profissional.registroConselho,
    },
    periodo: `${dataCurta(periodo.de)} a ${dataCurta(periodo.ate)}`,
    indicadores: [
      { rotulo: "Sessões realizadas", valor: String(resumo.sessoes) },
      {
        rotulo: "Receita estimada",
        valor: formatarMoeda(resumo.receita),
        detalhe: resumo.sessoesSemValor > 0 ? `${resumo.sessoesSemValor} sem valor fora da conta` : undefined,
      },
      { rotulo: "Valor médio por sessão", valor: resumo.ticketMedio === null ? "—" : formatarMoeda(resumo.ticketMedio) },
      { rotulo: "Duração média", valor: resumo.duracaoMediaMin === null ? "—" : `${resumo.duracaoMediaMin} min` },
      { rotulo: "Pacientes atendidos", valor: String(resumo.pacientesAtendidos) },
      { rotulo: "Sessões por paciente", valor: media },
      { rotulo: "Pacientes ativos", valor: String(carteira.ativos) },
      { rotulo: "Novos no período", valor: String(carteira.novosNoPeriodo) },
    ],
    mesAtual: {
      descricao: descreverComparacao(comparacao),
      indicadores: cartoesDoMes(mesAtual, mesAnterior).map((c) => ({
        rotulo: c.rotulo,
        valor: c.valor,
        // A fonte do PDF nao tem as setas da tela: o sinal e a cor fazem o papel.
        detalhe:
          c.variacao === null
            ? `sem base em ${mesAnt}`
            : `${c.variacao > 0 ? "+" : c.variacao < 0 ? "−" : ""}${Math.abs(c.variacao)}% vs ${mesAnt}`,
        tendencia:
          c.neutro || !c.variacao ? undefined : c.variacao > 0 ? ("alta" as const) : ("queda" as const),
      })),
    },
    meses: meses.map((m) => ({
      mes: m.mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
      sessoes: String(m.sessoes),
      receita: formatarMoeda(m.receita),
    })),
    pacientes: pacientes.map((p) => ({
      nome: p.nome ?? "Paciente anonimizado",
      sessoes: String(p.sessoes),
      receita: formatarMoeda(p.receita),
    })),
    geradoEm: formatarData(new Date()),
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Content-Disposition": `attachment; filename="relatorio-gerencial-${periodo.de}-a-${periodo.ate}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
