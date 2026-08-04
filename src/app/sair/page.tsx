import type { Metadata } from "next";

import { sair } from "./acoes";

export const metadata: Metadata = { title: "Sair" };

/**
 * Sair e um POST, nao um link.
 *
 * Com GET, qualquer `<img src="/sair">` numa pagina de terceiros derrubaria a
 * sessao do profissional. Server Action ja vem com protecao de origem embutida.
 */
export default function PaginaSair() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Sair</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Encerrar a sessao neste aparelho?
      </p>
      <form action={sair}>
        <button
          type="submit"
          className="w-full rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Sair
        </button>
      </form>
    </main>
  );
}
