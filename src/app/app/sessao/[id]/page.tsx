import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosObjetivo from "@/dados/objetivo";
import * as painel from "@/dados/painel";
import * as dadosRegistro from "@/dados/registro";
import type { RegistroComObjetivo } from "@/dados/registro";
import * as dadosResponsavel from "@/dados/responsavel";
import * as dadosSessao from "@/dados/sessao";
import { agruparPorPaciente, ESCALA } from "@/lib/evolucao";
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

/** Resultado de um objetivo na sessao encerrada: valor em destaque e a barra ate a meta, como no relatorio. */
function ResultadoObjetivo({ registro }: { registro: RegistroComObjetivo }) {
  const escala = ESCALA[registro.tipoMedida];
  const valor = Number(registro.valor);
  const meta = registro.metaValor === null ? null : Number(registro.metaValor);
  const binario = registro.tipoMedida === "binario";
  const naEscala = (v: number) => ((v - escala.min) / (escala.max - escala.min)) * 100;
  const atingiu = valor >= (meta ?? escala.max);

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-borda bg-painel p-4">
      <div className="flex items-start justify-between gap-4">
        <span className="font-medium text-balance">{registro.descricao}</span>
        <span className="shrink-0 text-right">
          <span className="text-xl font-semibold text-marca tabular-nums">{escala.rotulo(valor)}</span>
          {!binario && meta !== null ? (
            <span className="text-sm text-secundario tabular-nums"> de {escala.rotulo(meta)}</span>
          ) : null}
        </span>
      </div>
      {binario ? null : (
        <div aria-hidden="true" className="relative h-1.5 rounded-full bg-foreground/8">
          <div className="h-full rounded-full bg-marca" style={{ width: `${Math.max(naEscala(valor), 2)}%` }} />
          {meta !== null ? (
            <div
              className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-destaque"
              style={{ left: `calc(${naEscala(meta)}% - 1px)` }}
            />
          ) : null}
        </div>
      )}
      <p className={`text-xs font-medium ${atingiu ? "text-marca" : "text-apagado"}`}>
        {atingiu ? "Meta atingida" : "Em progresso"}
      </p>
      {registro.nota ? <p className="text-sm whitespace-pre-wrap">{registro.nota}</p> : null}
    </li>
  );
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

  const [objetivos, registros, fotos, assinaturas, responsaveis, medicoes] = await Promise.all([
    dadosObjetivo.listarAtivosPorPaciente(profissional.id, sessao.pacienteId),
    dadosRegistro.listarPorSessao(profissional.id, sessao.id),
    dadosFoto.listarPorSessao(profissional.id, sessao.id),
    dadosAssinatura.listarPorSessao(profissional.id, sessao.id),
    dadosResponsavel.listarPorPaciente(profissional.id, sessao.pacienteId),
    // So a sessao aberta usa: a medicao anterior de cada objetivo, como contexto.
    finalizada ? Promise.resolve([]) : painel.medicoesPorPaciente(profissional.id, sessao.pacienteId),
  ]);

  const ultimas: Record<string, string> = {};
  for (const objetivo of agruparPorPaciente(medicoes).get(sessao.pacienteId) ?? []) {
    const ponto = objetivo.pontos.at(-1);
    if (ponto) {
      const dia = ponto.em.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      ultimas[objetivo.id] = `${ESCALA[objetivo.tipoMedida].rotulo(ponto.valor)} em ${dia}`;
    }
  }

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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
      <header className="flex flex-col gap-1">
        {finalizada ? (
          <Link href={prontuario} className="inline-flex min-h-11 items-center self-start text-sm text-secundario underline">
            Voltar
          </Link>
        ) : (
          <VoltarSessao sessaoId={sessao.id} pacienteId={sessao.pacienteId} />
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          <Link href={prontuario} className="hover:underline">
            {sessao.pacienteNome ?? "(anonimizado)"}
          </Link>
        </h1>
        <p className="text-sm text-secundario tabular-nums">
          {finalizada ? "Sessão registrada" : "Registrando"} · {formatarData(sessao.checkinEm)} ·{" "}
          {sessao.checkoutEm
            ? `${horario(sessao.checkinEm)}–${horario(sessao.checkoutEm)}`
            : `entrada ${horario(sessao.checkinEm)}`}
        </p>
      </header>

      {finalizada ? (
        <>
          {/* Chegar aqui prova que o servidor gravou. So entao o rascunho some. */}
          <LimparRascunho sessaoId={sessao.id} />

          <EnviarRelatorio
            sessaoId={sessao.id}
            nomeArquivo={`relatorio-sessao-${paraCampoData(sessao.checkinEm)}.pdf`}
          />

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Objetivos medidos</h2>
            {registros.length === 0 ? (
              <p className="text-sm text-secundario">Nenhum objetivo medido nesta sessão.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {registros.map((registro) => (
                  <ResultadoObjetivo key={registro.id} registro={registro} />
                ))}
              </ul>
            )}
          </section>

          {sessao.observacao || sessao.orientacaoCasa ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Anotações</h2>
              {sessao.observacao ? (
                <div className="flex flex-col gap-1">
                  <h3 className="text-sm font-medium text-secundario">Observação</h3>
                  <p className="whitespace-pre-wrap">{sessao.observacao}</p>
                </div>
              ) : null}
              {sessao.orientacaoCasa ? (
                <div className="flex flex-col gap-1 rounded-xl bg-marca-suave p-4">
                  <h3 className="text-sm font-medium text-marca">Orientação para casa</h3>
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
        <RegistroDeSessao sessaoId={sessao.id} objetivos={objetivos} ultimas={ultimas}>
          {fotosEAssinatura}
        </RegistroDeSessao>
      )}
    </main>
  );
}
