"use client";

import Link from "next/link";
import { useActionState } from "react";

import { CampoSenha } from "@/componentes/campo-senha";

import { entrar, type EstadoEntrar } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base outline-none focus:border-marca dark:border-zinc-700 dark:bg-zinc-900";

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
        <CampoSenha name="senha" autoComplete="current-password" className={ESTILO_CAMPO} />
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.senha}</span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-marca transition-colors hover:bg-marca/90 px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
      >
        {pendente ? "Entrando..." : "Entrar"}
      </button>

      <Link href="/esqueci-senha" className="inline-flex min-h-11 items-center text-sm underline">
        Esqueci a senha
      </Link>

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Não tem conta?{" "}
        <Link href="/cadastro" className="underline">
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}
