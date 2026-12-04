"use client";

import { useActionState, useState } from "react";

// So tipos daqui: `import type` some na compilacao e nao puxa o driver do banco.
import type { Objetivo, StatusObjetivo } from "@/dados/objetivo";
import { prazoVencido } from "@/lib/evolucao";
import { formatarData } from "@/lib/formato";
import { MAX_OBJETIVOS_ATIVOS, ROTULO_PRAZO } from "@/lib/validacao";

import {
  alterarStatusObjetivo,
  atualizarObjetivo,
  criarObjetivo,
  moverObjetivo,
  type EstadoObjetivo,
} from "./acoes-objetivo";
import { FormularioObjetivo } from "./formulario-objetivo";

export const ROTULO_STATUS: Record<StatusObjetivo, string> = {
  ativo: "Ativo",
  atingido: "Atingido",
  suspenso: "Suspenso",
};

/** Transicoes oferecidas a partir de cada status. */
const TRANSICOES: Record<StatusObjetivo, { para: StatusObjetivo; rotulo: string }[]> = {
  ativo: [
    { para: "atingido", rotulo: "Atingido" },
    { para: "suspenso", rotulo: "Suspender" },
  ],
  atingido: [{ para: "ativo", rotulo: "Reativar" }],
  suspenso: [{ para: "ativo", rotulo: "Reativar" }],
};

const ESTILO_ACAO =
  "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-marca transition-colors hover:bg-marca-suave disabled:opacity-60";
const ESTILO_SETA =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-borda text-sm transition-colors hover:bg-foreground/5 disabled:opacity-30 disabled:hover:bg-transparent";

/** "Curto prazo (1 a 3 meses) · vence em 04/03/2027" */
function resumoPrazo(objetivo: Objetivo): string {
  if (!objetivo.prazo) return "Sem prazo definido";
  const vence = objetivo.venceEm && objetivo.status === "ativo" ? ` · vence em ${formatarData(objetivo.venceEm)}` : "";
  return `${ROTULO_PRAZO[objetivo.prazo]}${vence}`;
}

function BotaoStatus({
  pacienteId,
  objetivoId,
  para,
  rotulo,
  descricao,
}: {
  pacienteId: string;
  objetivoId: string;
  para: StatusObjetivo;
  rotulo: string;
  descricao: string;
}) {
  const [estado, alterar, pendente] = useActionState<EstadoObjetivo, FormData>(
    alterarStatusObjetivo.bind(null, pacienteId, objetivoId),
    {},
  );

  return (
    <form action={alterar} className="flex flex-col">
      <input type="hidden" name="status" value={para} />
      <button
        type="submit"
        disabled={pendente}
        aria-label={`${rotulo}: ${descricao}`}
        className={ESTILO_ACAO}
      >
        {rotulo}
      </button>
      {estado.erroGeral ? (
        <span role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estado.erroGeral}
        </span>
      ) : null}
    </form>
  );
}

function CartaoObjetivo({
  objetivo,
  pacienteId,
  primeiro,
  ultimo,
  somenteStatus,
}: {
  objetivo: Objetivo;
  pacienteId: string;
  /** Ausentes nos encerrados: a ordem so importa para os ativos. */
  primeiro?: boolean;
  ultimo?: boolean;
  somenteStatus: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const ativo = objetivo.status === "ativo";

  if (editando) {
    return (
      <li className="rounded-xl border border-borda bg-painel p-4">
        <FormularioObjetivo
          acao={atualizarObjetivo.bind(null, pacienteId, objetivo.id)}
          valoresIniciais={{ descricao: objetivo.descricao, prazo: objetivo.prazo ?? "" }}
          rotuloBotao="Salvar"
          aoCancelar={() => setEditando(false)}
        />
      </li>
    );
  }

  return (
    <li className={`flex flex-col gap-2 rounded-xl border border-borda p-4 ${ativo ? "bg-painel" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className={`font-medium text-balance ${ativo ? "" : "text-secundario"}`}>
            {objetivo.descricao}
          </span>
          <span className="text-sm text-secundario">
            {ativo ? resumoPrazo(objetivo) : `${ROTULO_STATUS[objetivo.status]} · ${resumoPrazo(objetivo)}`}
          </span>
          {prazoVencido(objetivo) ? (
            <span className="mt-1 inline-flex items-center gap-1.5 self-start rounded-full bg-destaque/10 px-2.5 py-0.5 text-xs font-medium text-destaque">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-destaque" />
              Prazo vencido
            </span>
          ) : null}
        </div>

        {/* Reordenar por botao, nao por arrastar: e uma tela de celular. */}
        {ativo && !somenteStatus ? (
          <div className="flex shrink-0 gap-1">
            <form action={moverObjetivo.bind(null, pacienteId, objetivo.id, "cima")}>
              <button
                type="submit"
                disabled={primeiro}
                aria-label={`Mover "${objetivo.descricao}" para cima`}
                className={ESTILO_SETA}
              >
                ↑
              </button>
            </form>
            <form action={moverObjetivo.bind(null, pacienteId, objetivo.id, "baixo")}>
              <button
                type="submit"
                disabled={ultimo}
                aria-label={`Mover "${objetivo.descricao}" para baixo`}
                className={ESTILO_SETA}
              >
                ↓
              </button>
            </form>
          </div>
        ) : null}
      </div>

      <div className="-ml-3 flex flex-wrap">
        {somenteStatus ? null : (
          <button
            type="button"
            onClick={() => setEditando(true)}
            aria-label={`Editar: ${objetivo.descricao}`}
            className={ESTILO_ACAO}
          >
            Editar
          </button>
        )}
        {TRANSICOES[objetivo.status].map((transicao) => (
          <BotaoStatus
            key={transicao.para}
            pacienteId={pacienteId}
            objetivoId={objetivo.id}
            para={transicao.para}
            rotulo={transicao.rotulo}
            descricao={objetivo.descricao}
          />
        ))}
      </div>
    </li>
  );
}

/**
 * Com `somenteStatus` (prontuario e avaliacao concluida) so se marca atingido,
 * suspenso ou reativa: criar e editar objetivo e coisa da avaliacao aberta.
 */
export function ListaObjetivos({
  pacienteId,
  objetivos,
  somenteStatus = false,
}: {
  pacienteId: string;
  objetivos: Objetivo[];
  somenteStatus?: boolean;
}) {
  const [adicionando, setAdicionando] = useState(false);
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo");
  const encerrados = objetivos.filter((objetivo) => objetivo.status !== "ativo");
  const cotaCheia = ativos.length >= MAX_OBJETIVOS_ATIVOS;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Ativos</h2>
          {adicionando || somenteStatus ? null : (
            <button
              type="button"
              onClick={() => setAdicionando(true)}
              disabled={cotaCheia}
              className="min-h-11 rounded-md bg-marca px-4 font-medium text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
            >
              Novo objetivo
            </button>
          )}
        </div>

        {cotaCheia && !adicionando && !somenteStatus ? (
          <p className="text-sm text-secundario">
            Limite de {MAX_OBJETIVOS_ATIVOS} ativos atingido. Marque algum como atingido ou suspenda
            para abrir espaço.
          </p>
        ) : null}

        {adicionando ? (
          <div className="rounded-xl border border-marca bg-painel p-4">
            <FormularioObjetivo
              acao={criarObjetivo.bind(null, pacienteId)}
              rotuloBotao="Adicionar"
              aoCancelar={() => setAdicionando(false)}
            />
          </div>
        ) : null}

        {ativos.length === 0 ? (
          <p className="text-sm text-secundario">
            Nenhum objetivo ativo.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ativos.map((objetivo, indice) => (
              <CartaoObjetivo
                key={objetivo.id}
                objetivo={objetivo}
                pacienteId={pacienteId}
                primeiro={indice === 0}
                ultimo={indice === ativos.length - 1}
                somenteStatus={somenteStatus}
              />
            ))}
          </ul>
        )}
      </section>

      {encerrados.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Encerrados</h2>
          <ul className="flex flex-col gap-3">
            {encerrados.map((objetivo) => (
              <CartaoObjetivo key={objetivo.id} objetivo={objetivo} pacienteId={pacienteId} somenteStatus={somenteStatus} />
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-sm text-secundario">
        {somenteStatus
          ? "Para criar ou editar objetivos, reabra a avaliação."
          : "Objetivo não se exclui. Atingido ou suspenso continua no histórico do paciente."}
      </p>
    </div>
  );
}
