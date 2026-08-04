"use client";

import { useActionState } from "react";

import type { Objetivo } from "@/dados/objetivo";

// A criacao usa a acao da tela de objetivos, e nao uma copia local: o limite de
// ativos e a validacao da meta valem igual pelos dois caminhos.
import { criarObjetivo, type EstadoObjetivo } from "../objetivos/acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

const ROTULO_MEDIDA = {
  escala_1_5: "escala 1 a 5",
  percentual: "percentual",
  binario: "sim ou nao",
} as const;

export function ObjetivosDaAvaliacao({
  pacienteId,
  objetivos,
}: {
  pacienteId: string;
  objetivos: Objetivo[];
}) {
  const [estado, criar, pendente] = useActionState<EstadoObjetivo, FormData>(
    criarObjetivo.bind(null, pacienteId),
    {},
  );

  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Objetivos</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Os objetivos criados aqui ficam vinculados a esta avaliacao.
        </p>
      </div>

      {objetivos.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Nenhum objetivo ainda.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {objetivos.map((objetivo) => (
            <li
              key={objetivo.id}
              className="flex flex-col gap-0.5 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
            >
              <span className="font-medium">{objetivo.descricao}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                {ROTULO_MEDIDA[objetivo.tipoMedida]}
                {objetivo.metaValor ? ` · meta ${objetivo.metaValor}` : ""} · {objetivo.status}
                {objetivo.avaliacaoId ? "" : " · sem avaliacao de origem"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form
        action={criar}
        className="flex flex-col gap-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
        noValidate
      >
        <span className="text-sm font-medium">Novo objetivo</span>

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
            defaultValue={estado.valores?.descricao}
            className={ESTILO_CAMPO}
          />
          {estado.errosPorCampo?.descricao ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo.descricao}
            </span>
          ) : null}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Tipo de medida</span>
          <select
            name="tipoMedida"
            defaultValue={estado.valores?.tipoMedida ?? "escala_1_5"}
            className={ESTILO_CAMPO}
          >
            <option value="escala_1_5">Escala de 1 a 5</option>
            <option value="percentual">Percentual</option>
            <option value="binario">Sim ou nao</option>
          </select>
          {estado.errosPorCampo?.tipoMedida ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo.tipoMedida}
            </span>
          ) : null}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Meta (opcional)</span>
          <input
            name="metaValor"
            type="text"
            inputMode="decimal"
            defaultValue={estado.valores?.metaValor}
            className={ESTILO_CAMPO}
          />
          {estado.errosPorCampo?.metaValor ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo.metaValor}
            </span>
          ) : null}
        </label>

        <button
          type="submit"
          disabled={pendente}
          className="rounded-md border border-zinc-300 px-4 py-2 font-medium disabled:opacity-60 dark:border-zinc-700"
        >
          {pendente ? "Adicionando..." : "Adicionar objetivo"}
        </button>
      </form>
    </section>
  );
}
