import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosObjetivo from "@/dados/objetivo";
import * as dadosRegistro from "@/dados/registro";
import * as dadosResponsavel from "@/dados/responsavel";
import * as dadosSessao from "@/dados/sessao";
import { formatarData, paraCampoData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { Assinatura } from "./assinatura";
import { EnviarRelatorio } from "./enviar-relatorio";
import { Fotos } from "./fotos";
import { LimparRascunho, RegistroDeSessao, VoltarSessao } from "./registro-de-sessao";

export const metadata: Metadata = { title: "Sessão" };

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function valorLegivel(valor: string, tipoMedida: string): string {
  if (tipoMedida === "binario") return Number(valor) === 1 ? "Sim" : "Não";
  if (tipoMedida === "percentual") return `${Number(valor)}%`;
  return String(Number(valor));
}

/**
 * Uma URL para os dois estados da sessao.
 *
 * Enquanto `checkout_em` e nulo, esta e a tela de registro. Depois do
 * check-out, vira o detalhe somente-leitura. Unificar evita um redirecionamento
 * no meio do fluxo e faz o link do historico funcionar nos dois casos.
 */
export default async function PaginaSessao({ params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const sessaoId = esquemaId.safeParse(id);
  if (!sessaoId.success) notFound();

  const sessao = await dadosSessao.buscarPorId(profissional.id, sessaoId.data);
  if (!sessao) notFound();

  const finalizada = sessao.checkoutEm !== null;

  const [objetivos, registros, fotos, assinaturas, responsaveis] = await Promise.all([
    dadosObjetivo.listarAtivosPorPaciente(profissional.id, sessao.pacienteId),
    dadosRegistro.listarPorSessao(profissional.id, sessao.id),
    dadosFoto.listarPorSessao(profissional.id, sessao.id),
    dadosAssinatura.listarPorSessao(profissional.id, sessao.id),
    dadosResponsavel.listarPorPaciente(profissional.id, sessao.pacienteId),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4 md:max-w-2xl md:p-6">
      <div className="flex flex-col gap-1">
        {finalizada ? null : <VoltarSessao sessaoId={sessao.id} pacienteId={sessao.pacienteId} />}
        <Link href={`/app/pacientes/${sessao.pacienteId}`} className="inline-flex min-h-11 items-center text-sm underline">
          {sessao.pacienteNome ?? "(anonimizado)"}
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">
          {finalizada ? "Sessão registrada" : "Registrar sessão"}
        </h1>
        <p className="text-sm text-secundario">
          {formatarData(sessao.checkinEm)} · entrada {horario(sessao.checkinEm)}
          {sessao.checkoutEm ? ` · saída ${horario(sessao.checkoutEm)}` : ""}
        </p>
      </div>

      {finalizada ? (
        <>
          {/* Chegar aqui prova que o servidor gravou. So entao o rascunho some. */}
          <LimparRascunho sessaoId={sessao.id} />

          <EnviarRelatorio
            sessaoId={sessao.id}
            nomeArquivo={`relatorio-sessao-${paraCampoData(sessao.checkinEm)}.pdf`}
          />

          <section className="flex flex-col gap-2">
            <h2 className="text-base font-medium">Objetivos medidos</h2>
            {registros.length === 0 ? (
              <p className="text-sm text-secundario">
                Nenhum objetivo medido nesta sessão.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {registros.map((registro) => (
                  <li
                    key={registro.id}
                    className="flex flex-col gap-0.5 rounded-md border border-borda bg-painel p-3"
                  >
                    <span className="font-medium">{registro.descricao}</span>
                    <span className="text-sm text-secundario">
                      {valorLegivel(registro.valor, registro.tipoMedida)}
                      {registro.metaValor && registro.tipoMedida !== "binario"
                        ? ` · meta ${valorLegivel(registro.metaValor, registro.tipoMedida)}`
                        : ""}
                    </span>
                    {registro.nota ? <span className="text-sm">{registro.nota}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {sessao.observacao ? (
            <section className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Observação</h2>
              <p className="whitespace-pre-wrap text-sm">{sessao.observacao}</p>
            </section>
          ) : null}

          {sessao.orientacaoCasa ? (
            <section className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Orientação para casa</h2>
              <p className="whitespace-pre-wrap text-sm">{sessao.orientacaoCasa}</p>
            </section>
          ) : null}
        </>
      ) : (
        <RegistroDeSessao sessaoId={sessao.id} objetivos={objetivos} />
      )}

      <Fotos
        sessaoId={sessao.id}
        fotos={fotos}
        temConsentimentoImagem={sessao.consentimentoImagemEm !== null}
        somenteLeitura={finalizada}
      />

      <Assinatura
        sessaoId={sessao.id}
        responsaveis={responsaveis}
        assinaturas={assinaturas}
        somenteLeitura={finalizada}
      />

      {finalizada ? (
        <Link
          href={`/app/pacientes/${sessao.pacienteId}/sessoes`}
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Ver todas as sessões deste paciente
        </Link>
      ) : null}
    </main>
  );
}
