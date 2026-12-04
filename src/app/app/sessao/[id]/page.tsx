import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EnviarPdf } from "@/componentes/enviar-pdf";
import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosResponsavel from "@/dados/responsavel";
import * as dadosSessao from "@/dados/sessao";
import { formatarData, paraCampoData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { Assinatura } from "./assinatura";
import { Fotos } from "./fotos";
import { LimparRascunho, RegistroDeSessao, VoltarSessao } from "./registro-de-sessao";

export const metadata: Metadata = { title: "Sessão" };

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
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

  const [fotos, assinaturas, responsaveis] = await Promise.all([
    dadosFoto.listarPorSessao(profissional.id, sessao.id),
    dadosAssinatura.listarPorSessao(profissional.id, sessao.id),
    dadosResponsavel.listarPorPaciente(profissional.id, sessao.pacienteId),
  ]);

  const prontuario = `/app/pacientes/${sessao.pacienteId}`;
  const fotosEAssinatura = (
    <>
      <Fotos
        sessaoId={sessao.id}
        pacienteId={sessao.pacienteId}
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
    </>
  );

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita
        voltar={finalizada ? prontuario : <VoltarSessao sessaoId={sessao.id} pacienteId={sessao.pacienteId} />}
        titulo={sessao.pacienteNome ?? "(anonimizado)"}
        // Anonimizado nao recebe texto novo (pacienteNome nulo e o sinal).
        acao={
          finalizada && sessao.pacienteNome !== null ? (
            <Link
              href={`/app/sessao/${sessao.id}/editar`}
              className="flex min-h-12 items-center rounded-xl bg-painel px-5 font-semibold text-marca transition-colors hover:bg-marca-suave"
            >
              Editar
            </Link>
          ) : null
        }
        subtitulo={
          <span className="tabular-nums">
            {finalizada ? "Sessão registrada" : "Registrando"} · {formatarData(sessao.checkinEm)} ·{" "}
            {sessao.checkoutEm
              ? `${horario(sessao.checkinEm)}–${horario(sessao.checkoutEm)}`
              : `entrada ${horario(sessao.checkinEm)}`}
          </span>
        }
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        {finalizada ? (
          <>
            {/* Chegar aqui prova que o servidor gravou. So entao o rascunho some. */}
            <LimparRascunho sessaoId={sessao.id} />

            <EnviarPdf
              url={`/app/sessao/${sessao.id}/relatorio`}
              titulo="Enviar o relatório desta sessão para a família?"
              documento="relatório"
              nomeArquivo={`relatorio-sessao-${paraCampoData(sessao.checkinEm)}.pdf`}
            />

            {sessao.observacao || sessao.orientacaoCasa ? (
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">Anotações</h2>
                {sessao.observacao ? (
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-medium text-secundario">Registro de Atendimento</h3>
                    <p className="whitespace-pre-wrap">{sessao.observacao}</p>
                  </div>
                ) : null}
                {sessao.orientacaoCasa ? (
                  <div className="flex flex-col gap-1 rounded-xl bg-marca-suave p-4">
                    <h3 className="text-sm font-medium text-marca">Orientações para família</h3>
                    <p className="whitespace-pre-wrap">{sessao.orientacaoCasa}</p>
                  </div>
                ) : null}
              </section>
            ) : null}

            {fotosEAssinatura}

            <Link
              href={`/app/pacientes/${sessao.pacienteId}/sessoes`}
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-marca hover:underline"
            >
              Ver todas as sessões deste paciente
            </Link>
          </>
        ) : (
          <RegistroDeSessao sessaoId={sessao.id}>
            {fotosEAssinatura}
          </RegistroDeSessao>
        )}
      </div>
    </main>
  );
}
