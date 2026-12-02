"use client";

import { useActionState, useState } from "react";

// So tipos daqui: `import type` some na compilacao e nao puxa o driver do banco.
import type { Objetivo, StatusObjetivo } from "@/dados/objetivo";
import { MAX_OBJETIVOS_ATIVOS } from "@/lib/validacao";

import {
  alterarStatusObjetivo,
  atualizarObjetivo,
  criarObjetivo,
  moverObjetivo,
  type EstadoObjetivo,
} from "./acoes";
import { FormularioObjetivo, OPCOES_MEDIDA } from "./formulario-objetivo";

const ROTULO_MEDIDA = Object.fromEntries(
  OPCOES_MEDIDA.map((opcao) => [opcao.valor, opcao.rotulo]),
) as Record<string, string>;

const ROTULO_STATUS: Record<StatusObjetivo, string> = {
  ativo: "Ativo",
  atingido: "Atingido",
  suspenso: "Suspenso",
};

/** Transicoes oferecidas a partir de cada status. */
const TRANSICOES: Record<StatusObjetivo, { para: StatusObjetivo; rotulo: string }[]> = {
  ativo: [
    { para: "atingido", rotulo: "Marcar como atingido" },
    { para: "suspenso", rotulo: "Suspender" },
  ],
  atingido: [{ para: "ativo", rotulo: "Reativar" }],
  suspenso: [{ para: "ativo", rotulo: "Reativar" }],
};

function BotaoStatus({
  pacienteId,
  objetivoId,
  para,
  rotulo,
}: {
  pacienteId: string;
  objetivoId: string;
  para: StatusObjetivo;
  rotulo: string;
}) {
  const [estado, alterar, pendente] = useActionState<EstadoObjetivo, FormData>(
    alterarStatusObjetivo.bind(null, pacienteId, objetivoId),
    {},
  );

  return (
    <form action={alterar} className="flex flex-col gap-1">
      <input type="hidden" name="status" value={para} />
      <button
        type="submit"
        disabled={pendente}
        className="inline-flex min-h-11 items-center rounded-md border border-zinc-300 px-3 text-sm disabled:opacity-60 dark:border-zinc-700"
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

function LinhaObjetivo({
  objetivo,
  pacienteId,
  primeiro,
  ultimo,
}: {
  objetivo: Objetivo;
  pacienteId: string;
  primeiro: boolean;
  ultimo: boolean;
}) {
  const [editando, setEditando] = useState(false);

  return (
    <li className="flex flex-col gap-3 rounded-md border border-borda bg-painel p-3">
      {editando ? (
        <FormularioObjetivo
          acao={atualizarObjetivo.bind(null, pacienteId, objetivo.id)}
          valoresIniciais={{
            descricao: objetivo.descricao,
            tipoMedida: objetivo.tipoMedida,
            metaValor: objetivo.metaValor ?? "",
          }}
          rotuloBotao="Salvar"
          aoCancelar={() => setEditando(false)}
        />
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{objetivo.descricao}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                {ROTULO_MEDIDA[objetivo.tipoMedida]}
                {objetivo.metaValor ? ` · meta ${objetivo.metaValor}` : ""} ·{" "}
                {ROTULO_STATUS[objetivo.status]}
              </span>
            </div>

            {/* Reordenar por botao, nao por arrastar: e uma tela de celular. */}
            <div className="flex shrink-0 gap-1">
              <form action={moverObjetivo.bind(null, pacienteId, objetivo.id, "cima")}>
                <button
                  type="submit"
                  disabled={primeiro}
                  aria-label={`Mover "${objetivo.descricao}" para cima`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-300 px-2.5 text-sm disabled:opacity-40 dark:border-zinc-700"
                >
                  ↑
                </button>
              </form>
              <form action={moverObjetivo.bind(null, pacienteId, objetivo.id, "baixo")}>
                <button
                  type="submit"
                  disabled={ultimo}
                  aria-label={`Mover "${objetivo.descricao}" para baixo`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-300 px-2.5 text-sm disabled:opacity-40 dark:border-zinc-700"
                >
                  ↓
                </button>
              </form>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="inline-flex min-h-11 items-center rounded-md border border-zinc-300 px-3 text-sm dark:border-zinc-700"
            >
              Editar
            </button>
            {TRANSICOES[objetivo.status].map((transicao) => (
              <BotaoStatus
                key={transicao.para}
                pacienteId={pacienteId}
                objetivoId={objetivo.id}
                para={transicao.para}
                rotulo={transicao.rotulo}
              />
            ))}
          </div>
        </>
      )}
    </li>
  );
}

export function ListaObjetivos({
  pacienteId,
  objetivos,
}: {
  pacienteId: string;
  objetivos: Objetivo[];
}) {
  const [adicionando, setAdicionando] = useState(false);
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo").length;
  const cotaCheia = ativos >= MAX_OBJETIVOS_ATIVOS;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {ativos} de {MAX_OBJETIVOS_ATIVOS} objetivos ativos.
      </p>

      {objetivos.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Nenhum objetivo ainda.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {objetivos.map((objetivo, indice) => (
            <LinhaObjetivo
              key={objetivo.id}
              objetivo={objetivo}
              pacienteId={pacienteId}
              primeiro={indice === 0}
              ultimo={indice === objetivos.length - 1}
            />
          ))}
        </ul>
      )}

      {adicionando ? (
        <div className="rounded-md border border-borda bg-painel p-3">
          <FormularioObjetivo
            acao={criarObjetivo.bind(null, pacienteId)}
            rotuloBotao="Adicionar"
            aoCancelar={() => setAdicionando(false)}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setAdicionando(true)}
            disabled={cotaCheia}
            className="rounded-md bg-marca transition-colors hover:bg-marca/90 px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
          >
            Novo objetivo
          </button>
          {cotaCheia ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Limite de {MAX_OBJETIVOS_ATIVOS} ativos atingido. Conclua ou suspenda algum para
              abrir espaco.
            </p>
          ) : null}
        </div>
      )}

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Objetivo não se exclui: atingido ou suspenso sai da tela de registro de sessão, mas
        continua no histórico do paciente.
      </p>
    </div>
  );
}
