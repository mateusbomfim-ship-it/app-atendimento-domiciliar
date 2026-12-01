"use client";

import { useActionState } from "react";

import type { Responsavel } from "@/dados/responsavel";

import { adicionarResponsavel, removerResponsavel, type EstadoFormulario } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

/**
 * Cada linha tem seu proprio useActionState porque cada remocao tem seu proprio
 * erro possivel — responsavel que ja assinou uma sessao nao pode ser removido.
 */
function LinhaResponsavel({
  responsavel,
  pacienteId,
}: {
  responsavel: Responsavel;
  pacienteId: string;
}) {
  const [estado, remover, pendente] = useActionState<EstadoFormulario, FormData>(
    removerResponsavel.bind(null, responsavel.id, pacienteId),
    {},
  );

  return (
    <li className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-medium">{responsavel.nome ?? "(anonimizado)"}</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            {responsavel.parentesco}
            {responsavel.telefone ? ` · ${responsavel.telefone}` : ""}
          </span>
        </div>
        <form action={remover}>
          <button
            type="submit"
            disabled={pendente}
            className="text-sm underline disabled:opacity-60"
          >
            Remover
          </button>
        </form>
      </div>
      <Erro mensagem={estado.erroGeral} />
    </li>
  );
}

export function Responsaveis({
  pacienteId,
  responsaveis,
  podeAdicionar,
}: {
  pacienteId: string;
  responsaveis: Responsavel[];
  /** Falso para paciente anonimizado: o servidor recusaria o contato novo. */
  podeAdicionar: boolean;
}) {
  const [estado, adicionar, pendente] = useActionState<EstadoFormulario, FormData>(
    adicionarResponsavel.bind(null, pacienteId),
    {},
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Responsaveis</h2>

      {responsaveis.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Nenhum responsavel cadastrado.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {responsaveis.map((responsavel) => (
            <LinhaResponsavel
              key={responsavel.id}
              responsavel={responsavel}
              pacienteId={pacienteId}
            />
          ))}
        </ul>
      )}

      {podeAdicionar ? (
      <form
        action={adicionar}
        className="flex flex-col gap-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
        noValidate
      >
        <span className="text-sm font-medium">Adicionar responsavel</span>

        {estado.erroGeral ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {estado.erroGeral}
          </p>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="text-sm">Nome</span>
          <input name="nome" type="text" defaultValue={estado.valores?.nome} className={ESTILO_CAMPO} />
          <Erro mensagem={estado.errosPorCampo?.nome} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Telefone</span>
          <input
            name="telefone"
            type="tel"
            defaultValue={estado.valores?.telefone}
            className={ESTILO_CAMPO}
          />
          <Erro mensagem={estado.errosPorCampo?.telefone} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Parentesco</span>
          <input
            name="parentesco"
            type="text"
            defaultValue={estado.valores?.parentesco}
            className={ESTILO_CAMPO}
          />
          <Erro mensagem={estado.errosPorCampo?.parentesco} />
        </label>

        <button
          type="submit"
          disabled={pendente}
          className="rounded-md border border-zinc-300 px-4 py-2 font-medium disabled:opacity-60 dark:border-zinc-700"
        >
          {pendente ? "Adicionando..." : "Adicionar"}
        </button>
      </form>
      ) : null}
    </section>
  );
}
