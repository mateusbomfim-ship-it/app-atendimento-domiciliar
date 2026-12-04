import type { Metadata } from "next";
import Link from "next/link";

import { EnviarPdf } from "@/componentes/enviar-pdf";
import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as gestao from "@/dados/gestao";
import * as dadosPaciente from "@/dados/paciente";
import { formatarMoeda, mesPorExtenso } from "@/lib/formato";
import { hoje, inicioDoMes } from "@/lib/periodo";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId, esquemaMes } from "@/lib/validacao";

export const metadata: Metadata = { title: "Extrato para a família" };

const ESTILO_CAMPO = "min-h-11 rounded-md border border-campo bg-painel px-3 text-base";

/**
 * Extrato mensal de um paciente: datas, valor de cada sessao e total, para a
 * familia se organizar. Nao e cobranca. A tela mostra a previa e os avisos
 * (sessao sem valor) que nao vao para o PDF.
 */
export default async function PaginaExtrato({
  searchParams,
}: {
  searchParams: Promise<{ paciente?: string; mes?: string }>;
}) {
  const profissional = await exigirProfissional();
  const busca = await searchParams;

  const dia = hoje();
  // Padrao: o mes anterior, que e quando o extrato costuma ser enviado.
  const mesValido = esquemaMes.safeParse(busca.mes);
  const mes = mesValido.success ? mesValido.data : inicioDoMes(dia, 1).slice(0, 7);
  const pacienteId = esquemaId.safeParse(busca.paciente);

  const [pacientes, extrato] = await Promise.all([
    dadosPaciente.listar(profissional.id, { incluirInativos: true }),
    pacienteId.success ? gestao.extratoDoPaciente(profissional.id, pacienteId.data, mes) : null,
  ]);
  // Anonimizado nao tem nome, e extrato sem nome nao tem para quem ir.
  const comNome = pacientes.filter((p) => p.nome !== null);
  const nomeMes = mesPorExtenso(mes);
  const quantidade = extrato?.sessoes.length ?? 0;

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina
        estreita
        voltar="/app/gestao"
        titulo="Extrato para a família"
        subtitulo="Sessões e valor do mês, para a família se organizar. Não é cobrança."
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        <form className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            <span className="text-secundario">Paciente</span>
            <select
              name="paciente"
              defaultValue={pacienteId.success ? pacienteId.data : ""}
              className={ESTILO_CAMPO}
            >
              <option value="" disabled>
                Escolha o paciente
              </option>
              {comNome.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-secundario">Mês</span>
            <input name="mes" type="month" max={dia.slice(0, 7)} defaultValue={mes} className={ESTILO_CAMPO} />
          </label>
          <button type="submit" className="min-h-11 rounded-md bg-marca px-4 font-medium text-marca-contraste">
            Ver extrato
          </button>
        </form>

        {busca.paciente && !extrato ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            Paciente não encontrado.
          </p>
        ) : null}

        {extrato ? (
          <>
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">
                {extrato.pacienteNome} · <span className="font-normal">{nomeMes}</span>
              </h2>

              {quantidade === 0 ? (
                <p className="text-sm text-secundario">Nenhuma sessão finalizada em {nomeMes}.</p>
              ) : (
                <>
                  <dl className="flex items-center justify-between rounded-xl bg-marca-suave p-4">
                    <div>
                      <dt className="text-xs text-marca">Sessões realizadas</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{quantidade}</dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-xs text-marca">Valor total</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{formatarMoeda(extrato.total)}</dd>
                    </div>
                  </dl>

                  {extrato.sessoesSemValor > 0 ? (
                    <div
                      role="alert"
                      className="flex flex-col gap-1 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
                    >
                      <p>
                        {extrato.sessoesSemValor === 1
                          ? "1 sessão está sem valor e sai com “—” no extrato."
                          : `${extrato.sessoesSemValor} sessões estão sem valor e saem com “—” no extrato.`}{" "}
                        Corrija antes de enviar:
                      </p>
                      <ul className="flex flex-wrap gap-x-3">
                        {extrato.sessoes
                          .filter((s) => s.valor === null)
                          .map((s) => (
                            <li key={s.id}>
                              <Link href={`/app/sessao/${s.id}/editar`} className="font-medium underline">
                                {s.data}
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : null}

                  <table className="w-full overflow-hidden rounded-xl border border-borda bg-painel text-sm">
                    <thead>
                      <tr className="text-left text-xs text-apagado">
                        <th className="px-4 py-2 font-normal">Data do atendimento</th>
                        <th className="px-4 py-2 text-right font-normal">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extrato.sessoes.map((s) => (
                        <tr key={s.id} className="border-t border-borda">
                          <td className="px-4 py-2 tabular-nums">{s.data}</td>
                          <td className="px-4 py-2 text-right tabular-nums">
                            {s.valor === null ? "—" : formatarMoeda(s.valor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </section>

            {quantidade > 0 && pacienteId.success ? (
              <EnviarPdf
                // Trocar de paciente ou mes descarta o PDF ja baixado.
                key={`${pacienteId.data}-${mes}`}
                url={`/app/gestao/extrato.pdf?paciente=${pacienteId.data}&mes=${mes}`}
                nomeArquivo={`extrato-${mes}.pdf`}
                titulo="Enviar o extrato para a família?"
                documento="extrato"
              />
            ) : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
