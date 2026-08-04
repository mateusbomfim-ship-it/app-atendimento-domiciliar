"use client";

import Link from "next/link";
import { useActionState } from "react";

import { cadastrar, type EstadoCadastro } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

const CAMPOS = [
  { nome: "nome", rotulo: "Nome", tipo: "text", autoComplete: "name" },
  { nome: "registroConselho", rotulo: "Registro do conselho", tipo: "text", autoComplete: "off" },
  { nome: "especialidade", rotulo: "Especialidade", tipo: "text", autoComplete: "off" },
  { nome: "email", rotulo: "E-mail", tipo: "email", autoComplete: "email" },
] as const;

export function FormularioCadastro() {
  const [estado, acao, pendente] = useActionState<EstadoCadastro, FormData>(cadastrar, {});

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

      {CAMPOS.map((campo) => (
        <label key={campo.nome} className="flex flex-col gap-1">
          <span className="text-sm font-medium">{campo.rotulo}</span>
          <input
            name={campo.nome}
            type={campo.tipo}
            autoComplete={campo.autoComplete}
            defaultValue={estado.valores?.[campo.nome]}
            className={ESTILO_CAMPO}
          />
          {estado.errosPorCampo?.[campo.nome] ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo[campo.nome]}
            </span>
          ) : null}
        </label>
      ))}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Senha</span>
        <input
          name="senha"
          type="password"
          autoComplete="new-password"
          className={ESTILO_CAMPO}
        />
        <span className="text-sm text-zinc-600 dark:text-zinc-400">Minimo de 10 caracteres.</span>
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.senha}</span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pendente ? "Criando conta..." : "Criar conta"}
      </button>

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Ja tem conta?{" "}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
