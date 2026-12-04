import * as gestao from "@/dados/gestao";
import { gerarCsv } from "@/lib/csv";
import { lerPeriodo } from "@/lib/periodo";
import { exigirProfissional } from "@/lib/sessao-login";

/** Planilha das sessoes do periodo da Gestao. Gerada a cada pedido, nunca guardada. */
export async function GET(requisicao: Request) {
  const profissional = await exigirProfissional();
  const busca = new URL(requisicao.url).searchParams;
  const { periodo } = lerPeriodo({ de: busca.get("de"), ate: busca.get("ate") });

  const sessoes = await gestao.sessoesDoPeriodo(profissional.id, periodo);
  const csv = gerarCsv(
    ["Data", "Horário", "Paciente", "Duração (min)", "Valor (R$)"],
    sessoes.map((s) => [
      s.data,
      s.horario,
      s.pacienteNome ?? "Paciente anonimizado",
      s.duracaoMin,
      // Virgula decimal: o Excel em portugues le "150,00" como numero.
      s.valor === null ? null : s.valor.replace(".", ","),
    ]),
  );

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // Nome so com o periodo: nada de paciente no historico de downloads.
      "Content-Disposition": `attachment; filename="sessoes-${periodo.de}-a-${periodo.ate}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
