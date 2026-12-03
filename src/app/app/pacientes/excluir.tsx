"use client";

import { useActionState, useState } from "react";

import { excluirPaciente, type EstadoFormulario } from "./acoes";

/**
 * Exclusao fisica: a operacao mais destrutiva do sistema. Mesma barreira da
 * anonimizacao (bloco fechado, palavra digitada) mais uma caixa de ciencia —
 * a dupla confirmacao da regra 12. O servidor confere as duas.
 */
export function ExcluirPaciente({ pacienteId }: { pacienteId: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, excluir, pendente] = useActionState<EstadoFormulario, FormData>(
    excluirPaciente.bind(null, pacienteId),
    {},
  );

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="min-h-11 self-start text-sm text-red-700 underline dark:text-red-300"
      >
        Excluir definitivamente
      </button>
    );
  }

  return (
    <form action={excluir} className="flex flex-col gap-3 rounded-md border border-red-300 p-3 dark:border-red-900">
      <p className="text-sm">
        Isto apaga <strong>todo o prontuário</strong>: cadastro, responsáveis, avaliação, objetivos,
        sessões, fotos e assinaturas. Nada fica guardado, nem sem identificação.{" "}
        <strong>Não há como desfazer.</strong>
      </p>
      <p className="text-sm text-secundario">
        Se você ainda precisa guardar o prontuário, use &quot;Anonimizar&quot;.
      </p>

      {estado.erroGeral ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex min-h-11 items-start gap-2 text-sm">
        <input type="checkbox" name="ciente" value="sim" required className="mt-1 size-4" />
        Entendo que o prontuário completo será apagado e não poderá ser recuperado
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm">Digite EXCLUIR para confirmar</span>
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
          {pendente ? "Excluindo..." : "Excluir definitivamente"}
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
