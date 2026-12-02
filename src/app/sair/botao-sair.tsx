"use client";

import { limparTodos } from "@/lib/rascunho-sessao";

/**
 * Limpa os rascunhos de sessao ANTES de entregar a acao ao servidor.
 *
 * O rascunho tem dado de saude. Sair sem apagar deixaria medicoes e observacoes
 * no aparelho depois que a conta ja nao esta mais aberta — e o aparelho pode ser
 * emprestado, perdido ou compartilhado.
 *
 * `limparTodos` varre todas as chaves, nao so a da sessao atual: pode haver
 * rascunho de um atendimento anterior que nunca foi finalizado.
 */
export function BotaoSair({ sair }: { sair: () => Promise<void> }) {
  return (
    <form
      action={async () => {
        limparTodos();
        await sair();
      }}
    >
      <button
        type="submit"
        className="min-h-12 w-full rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 font-medium text-marca-contraste"
      >
        Sair
      </button>
    </form>
  );
}
