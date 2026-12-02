"use client";

import Link from "next/link";
import { useActionState } from "react";

import { pedirRedefinicao, type EstadoEsqueciSenha } from "./acoes";

export function FormularioEsqueciSenha() {
  const [estado, acao, pendente] = useActionState<EstadoEsqueciSenha, FormData>(
    pedirRedefinicao,
    {},
  );

  if (estado.enviado) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm">
          Se houver uma conta com esse e-mail, enviamos um link para criar uma senha nova. O link
          vale por 30 minutos. Confira também a caixa de spam.
        </p>
        <Link href="/entrar" className="inline-flex min-h-11 items-center text-sm underline">
          Voltar para o login
        </Link>
      </div>
    );
  }

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">E-mail da conta</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={estado.email}
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base outline-none focus:border-marca dark:border-zinc-700 dark:bg-zinc-900"
        />
        {estado.errosPorCampo?.email ? (
          <span className="text-sm text-red-700 dark:text-red-300">{estado.errosPorCampo.email}</span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-marca transition-colors hover:bg-marca/90 px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
      >
        {pendente ? "Enviando..." : "Enviar link"}
      </button>

      <Link href="/entrar" className="inline-flex min-h-11 items-center text-sm underline">
        Voltar para o login
      </Link>
    </form>
  );
}
