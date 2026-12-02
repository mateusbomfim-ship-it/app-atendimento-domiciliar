"use client";

import { useActionState } from "react";

import { CampoSenha } from "@/componentes/campo-senha";

export type EstadoNovaSenha = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
};

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base outline-none focus:border-marca dark:border-zinc-700 dark:bg-zinc-900";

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
        <CampoSenha name="senha" autoComplete="new-password" className={ESTILO_CAMPO} />
        <span className="text-sm text-zinc-600 dark:text-zinc-400">Pelo menos 10 caracteres.</span>
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.senha}</span>
        ) : null}
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Repita a senha nova</span>
        <CampoSenha name="confirmacao" autoComplete="new-password" className={ESTILO_CAMPO} />
        {estado.errosPorCampo?.confirmacao ? (
          <span className="text-sm text-red-700 dark:text-red-300">
            {estado.errosPorCampo.confirmacao}
          </span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-marca transition-colors hover:bg-marca/90 px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
      >
        {pendente ? "Salvando..." : "Salvar senha"}
      </button>
    </form>
  );
}
