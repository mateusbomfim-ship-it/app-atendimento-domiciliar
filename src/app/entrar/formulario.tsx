"use client";

import Link from "next/link";
import { useActionState } from "react";

import { entrar, type EstadoEntrar } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

export function FormularioEntrar() {
  const [estado, acao, pendente] = useActionState<EstadoEntrar, FormData>(entrar, {});

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">E-mail</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={estado.email}
          className={ESTILO_CAMPO}
        />
        {estado.errosPorCampo?.email ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.email}</span>
        ) : null}
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Senha</span>
        <input
          name="senha"
          type="password"
          autoComplete="current-password"
          className={ESTILO_CAMPO}
        />
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.senha}</span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pendente ? "Entrando..." : "Entrar"}
      </button>

      <Link href="/esqueci-senha" className="text-sm underline">
        Esqueci a senha
      </Link>

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Nao tem conta?{" "}
        <Link href="/cadastro" className="underline">
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}
