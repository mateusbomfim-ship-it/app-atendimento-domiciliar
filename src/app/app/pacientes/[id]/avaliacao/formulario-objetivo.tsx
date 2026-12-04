"use client";

import { useActionState } from "react";

import { ROTULO_PRAZO } from "@/lib/validacao";

import type { EstadoObjetivo } from "./acoes-objetivo";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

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
  valoresIniciais?: { descricao: string; prazo: string };
  rotuloBotao: string;
  aoCancelar?: () => void;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoObjetivo, FormData>(acao, {});
  const valores = estado.valores ?? valoresIniciais;

  return (
    <form action={enviar} className="flex flex-col gap-4" noValidate>
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Descrição</span>
        <textarea name="descricao" rows={2} defaultValue={valores?.descricao} className={ESTILO_CAMPO} />
        <Erro mensagem={estado.errosPorCampo?.descricao} />
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">Prazo</legend>
        {Object.entries(ROTULO_PRAZO).map(([valor, rotulo]) => (
          <label key={valor} className="flex min-h-11 items-center gap-3 rounded-md border border-borda px-3 has-checked:border-marca has-checked:bg-marca-suave">
            <input type="radio" name="prazo" value={valor} defaultChecked={valores?.prazo === valor} className="accent-marca" />
            <span>{rotulo}</span>
          </label>
        ))}
        <Erro mensagem={estado.errosPorCampo?.prazo} />
      </fieldset>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pendente}
          className="min-h-11 flex-1 rounded-md bg-marca px-4 font-medium text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
        >
          {pendente ? "Salvando..." : rotuloBotao}
        </button>
        {aoCancelar ? (
          <button
            type="button"
            onClick={aoCancelar}
            className="min-h-11 rounded-md border border-borda px-4 font-medium text-secundario transition-colors hover:bg-foreground/5"
          >
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}
