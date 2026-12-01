"use client";

import { useActionState } from "react";

export type EstadoNovaSenha = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
};

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

/** Senha nova + confirmacao. Usado na troca da senha temporaria e na redefinicao por e-mail. */
export function FormularioNovaSenha({
  acao,
}: {
  acao: (estado: EstadoNovaSenha, formulario: FormData) => Promise<EstadoNovaSenha>;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoNovaSenha, FormData>(acao, {});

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
        <span className="text-sm font-medium">Senha nova</span>
        <input name="senha" type="password" autoComplete="new-password" className={ESTILO_CAMPO} />
        <span className="text-sm text-zinc-600 dark:text-zinc-400">Pelo menos 10 caracteres.</span>
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.senha}</span>
        ) : null}
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Repita a senha nova</span>
        <input
          name="confirmacao"
          type="password"
          autoComplete="new-password"
          className={ESTILO_CAMPO}
        />
        {estado.errosPorCampo?.confirmacao ? (
          <span className="text-sm text-red-700 dark:text-red-300">
            {estado.errosPorCampo.confirmacao}
          </span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pendente ? "Salvando..." : "Salvar senha"}
      </button>
    </form>
  );
}
