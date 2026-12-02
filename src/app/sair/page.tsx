import type { Metadata } from "next";

import { sair } from "./acoes";
import { BotaoSair } from "./botao-sair";

export const metadata: Metadata = { title: "Sair" };

/**
 * Sair e um POST, nao um link.
 *
 * Com GET, qualquer `<img src="/sair">` numa pagina de terceiros derrubaria a
 * sessao do profissional. Server Action ja vem com protecao de origem embutida.
 *
 * O botao e um componente de cliente porque precisa apagar os rascunhos do
 * localStorage antes de chamar a acao — dado de saude nao fica no aparelho
 * depois que a conta se fecha.
 */
export default function PaginaSair() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Sair</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Encerrar a sessão neste aparelho? Rascunhos de sessão não finalizados serão apagados deste
        aparelho.
      </p>
      <BotaoSair sair={sair} />
    </main>
  );
}
