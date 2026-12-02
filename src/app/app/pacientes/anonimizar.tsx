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
        className="min-h-11 self-start text-sm text-red-700 underline dark:text-red-300"
      >
        Anonimizar paciente
      </button>
    );
  }

  return (
    <form action={anonimizar} className="flex flex-col gap-2 rounded-md border border-red-300 p-3 dark:border-red-900">
      <p className="text-sm">
        Isto apaga <strong>nome, endereço, contatos dos responsáveis, fotos e assinaturas</strong>.
        Avaliação, objetivos e sessões são mantidos sem identificação, por causa do dever de guarda
        do prontuário. <strong>Não há como desfazer.</strong>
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
          className="min-h-11 rounded-md border border-campo bg-painel px-3 text-base outline-none focus:border-marca"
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
          className="min-h-11 rounded-md border border-borda px-4 font-medium"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
