"use client";

import { useActionState, useState } from "react";

import { anonimizarPaciente, type EstadoFormulario } from "./acoes";

/**
 * Anonimizacao e irreversivel e fica na mesma tela que "Inativar", que nao e.
 * Por isso a barreira: o bloco vem fechado, e abrir exige digitar a palavra.
 * Um toque errado nao pode custar um prontuario.
 */
export function Anonimizar({ pacienteId }: { pacienteId: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, anonimizar, pendente] = useActionState<EstadoFormulario, FormData>(
    anonimizarPaciente.bind(null, pacienteId),
    {},
  );

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="min-h-11 self-start text-sm underline"
      >
        Anonimizar paciente
      </button>
    );
  }

  return (
    <form action={anonimizar} className="flex flex-col gap-2 rounded-md border border-red-300 p-3 dark:border-red-900">
      <p className="text-sm">
        Isto apaga <strong>nome, endereco, contatos dos responsaveis, fotos e assinaturas</strong>.
        Avaliacao, objetivos e sessoes sao mantidos sem identificacao, por causa do dever de guarda
        do prontuario. <strong>Nao ha como desfazer.</strong>
      </p>

      {estado.erroGeral ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm">Digite ANONIMIZAR para confirmar</span>
        <input
          name="confirmacao"
          type="text"
          autoComplete="off"
          className="min-h-11 rounded-md border border-zinc-300 px-3 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
        />
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pendente}
          className="min-h-11 flex-1 rounded-md bg-red-700 px-4 font-medium text-white disabled:opacity-60"
        >
          {pendente ? "Anonimizando..." : "Anonimizar"}
        </button>
        <button
          type="button"
          onClick={() => setAberto(false)}
          className="min-h-11 rounded-md border border-zinc-300 px-4 font-medium dark:border-zinc-700"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
