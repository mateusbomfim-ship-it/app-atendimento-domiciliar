import * as gestao from "@/dados/gestao";
import * as dadosProfissional from "@/dados/profissional";
import { gerarExtratoPdf } from "@/lib/extrato-pdf";
import { formatarData, formatarMoeda, mesPorExtenso } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { ESPECIALIDADES, esquemaId, esquemaMes } from "@/lib/validacao";

/**
 * Extrato mensal de um paciente, para a familia. Gerado a cada pedido, nunca
 * guardado. Paciente de outro profissional, anonimizado ou parametro invalido:
 * 404, sem distinguir os casos.
 */

const NAO_ENCONTRADO = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(requisicao: Request) {
  const autenticado = await exigirProfissional();
  const busca = new URL(requisicao.url).searchParams;
  const pacienteId = esquemaId.safeParse(busca.get("paciente"));
  const mes = esquemaMes.safeParse(busca.get("mes"));
  if (!pacienteId.success || !mes.success) return NAO_ENCONTRADO();

  const [profissional, extrato] = await Promise.all([
    dadosProfissional.buscarPorId(autenticado.id),
    gestao.extratoDoPaciente(autenticado.id, pacienteId.data, mes.data),
  ]);
  if (!profissional || !extrato) return NAO_ENCONTRADO();

  const quantidade = extrato.sessoes.length;
  const pdf = await gerarExtratoPdf({
    profissional: {
      nome: profissional.nome,
      especialidade:
        profissional.especialidade === "outro" && profissional.especialidadeOutra
          ? profissional.especialidadeOutra
          : ESPECIALIDADES[profissional.especialidade],
      registroConselho: profissional.registroConselho,
    },
    paciente: extrato.pacienteNome,
    mes: mesPorExtenso(mes.data),
    sessoes: extrato.sessoes.map((s) => ({ data: s.data, valor: s.valor === null ? "—" : formatarMoeda(s.valor) })),
    total: { sessoes: `${quantidade} ${quantidade === 1 ? "sessão" : "sessões"}`, valor: formatarMoeda(extrato.total) },
    geradoEm: formatarData(new Date()),
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      // Nome do arquivo so com o mes: nada do paciente no historico de downloads.
      "Content-Disposition": `attachment; filename="extrato-${mes.data}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
