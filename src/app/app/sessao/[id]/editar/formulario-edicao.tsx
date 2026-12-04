"use client";

import Link from "next/link";
import { useActionState } from "react";

import { editarSessao, type EstadoEdicao } from "../acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

export function FormularioEdicao({
  sessaoId,
  valoresIniciais,
  hoje,
}: {
  sessaoId: string;
  valoresIniciais: { data: string; observacao: string; orientacaoCasa: string; valor: string };
  hoje: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoEdicao, FormData>(
    editarSessao.bind(null, sessaoId),
    {},
  );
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
        <span className="text-sm font-medium">Data da sessão</span>
        <input name="data" type="date" max={hoje} defaultValue={valores.data} className={ESTILO_CAMPO} />
        <Erro mensagem={estado.errosPorCampo?.data} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Valor da sessão</span>
        <div className="flex items-center rounded-md border border-campo bg-painel focus-within:border-marca">
          <span className="pl-3 text-secundario">R$</span>
          <input
            name="valor"
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={valores.valor}
            className="w-full bg-transparent px-2 py-2.5 text-base outline-none"
          />
        </div>
        <span className="text-sm text-secundario">Só desta sessão; o valor do paciente não muda.</span>
        <Erro mensagem={estado.errosPorCampo?.valor} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Registro de Atendimento</span>
        <textarea name="observacao" rows={6} defaultValue={valores.observacao} className={ESTILO_CAMPO} />
        <Erro mensagem={estado.errosPorCampo?.observacao} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Orientações para família</span>
        <textarea name="orientacaoCasa" rows={4} defaultValue={valores.orientacaoCasa} className={ESTILO_CAMPO} />
        <Erro mensagem={estado.errosPorCampo?.orientacaoCasa} />
      </label>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pendente}
          className="flex-1 rounded-md bg-marca px-4 py-2.5 font-medium text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
        >
          {pendente ? "Salvando..." : "Salvar alterações"}
        </button>
        <Link href={`/app/sessao/${sessaoId}`} className="rounded-md border border-borda px-4 py-2.5 font-medium">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
