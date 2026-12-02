"use client";

import { useActionState, useState } from "react";

import type { EstadoObjetivo } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

/** O rotulo diz como o valor sera coletado na sessao, nao so o nome do tipo. */
export const OPCOES_MEDIDA = [
  { valor: "escala_1_5", rotulo: "Escala de 1 a 5", coleta: "botões de 1 a 5", faixaMeta: "De 1 a 5" },
  { valor: "percentual", rotulo: "Percentual", coleta: "número de 0 a 100", faixaMeta: "De 0 a 100%" },
  { valor: "binario", rotulo: "Sim ou não", coleta: "sim ou não", faixaMeta: null },
] as const;

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

/** "4.00" do banco vira "4" no campo. */
function metaParaCampo(meta: string | undefined): string {
  return meta ? String(Number(meta.replace(",", "."))) : "";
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
  const [tipo, setTipo] = useState(valores?.tipoMedida ?? "escala_1_5");
  const faixaMeta = OPCOES_MEDIDA.find((opcao) => opcao.valor === tipo)?.faixaMeta;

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

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Como será medido</span>
        <select
          name="tipoMedida"
          value={tipo}
          onChange={(evento) => setTipo(evento.target.value)}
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

      {/* Em sim/nao a meta e sempre "Sim": nao ha o que perguntar. */}
      {faixaMeta ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Meta (opcional)</span>
          <input
            name="metaValor"
            type="text"
            inputMode="decimal"
            defaultValue={metaParaCampo(valores?.metaValor)}
            className={ESTILO_CAMPO}
          />
          <span className="text-sm text-secundario">{faixaMeta}</span>
          <Erro mensagem={estado.errosPorCampo?.metaValor} />
        </label>
      ) : (
        <input type="hidden" name="metaValor" value="1" />
      )}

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
