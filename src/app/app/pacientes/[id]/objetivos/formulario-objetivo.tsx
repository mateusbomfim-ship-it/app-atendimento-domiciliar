"use client";

import { useActionState } from "react";

import type { EstadoObjetivo } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

/** O rotulo diz como o valor sera coletado na sessao, nao so o nome do tipo. */
export const OPCOES_MEDIDA = [
  { valor: "escala_1_5", rotulo: "Escala de 1 a 5", coleta: "botoes de 1 a 5" },
  { valor: "percentual", rotulo: "Percentual", coleta: "numero de 0 a 100" },
  { valor: "binario", rotulo: "Sim ou nao", coleta: "sim ou nao" },
] as const;

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

export function FormularioObjetivo({
  acao,
  valoresIniciais,
  rotuloBotao,
  aoCancelar,
}: {
  acao: (estado: EstadoObjetivo, formulario: FormData) => Promise<EstadoObjetivo>;
  valoresIniciais?: { descricao: string; tipoMedida: string; metaValor: string };
  rotuloBotao: string;
  aoCancelar?: () => void;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoObjetivo, FormData>(acao, {});
  const valores = estado.valores ?? valoresIniciais;

  return (
    <form action={enviar} className="flex flex-col gap-3" noValidate>
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm">Descricao</span>
        <textarea
          name="descricao"
          rows={2}
          defaultValue={valores?.descricao}
          className={ESTILO_CAMPO}
        />
        <Erro mensagem={estado.errosPorCampo?.descricao} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm">Como sera medido</span>
        <select
          name="tipoMedida"
          defaultValue={valores?.tipoMedida ?? "escala_1_5"}
          className={ESTILO_CAMPO}
        >
          {OPCOES_MEDIDA.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo} — {opcao.coleta}
            </option>
          ))}
        </select>
        <Erro mensagem={estado.errosPorCampo?.tipoMedida} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm">Meta (opcional)</span>
        <input
          name="metaValor"
          type="text"
          inputMode="decimal"
          defaultValue={valores?.metaValor}
          className={ESTILO_CAMPO}
        />
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          Precisa caber na escala escolhida acima.
        </span>
        <Erro mensagem={estado.errosPorCampo?.metaValor} />
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pendente}
          className="flex-1 rounded-md bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pendente ? "Salvando..." : rotuloBotao}
        </button>
        {aoCancelar ? (
          <button
            type="button"
            onClick={aoCancelar}
            className="rounded-md border border-zinc-300 px-4 py-2 font-medium dark:border-zinc-700"
          >
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}
