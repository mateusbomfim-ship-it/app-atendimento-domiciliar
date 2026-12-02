import type { Metadata } from "next";
import Link from "next/link";

import * as dadosRedefinicao from "@/dados/redefinicao-senha";
import { hashDoToken } from "@/lib/sessao-login";
import { esquemaTokenRedefinicao } from "@/lib/validacao";

import { FormularioNovaSenha } from "../../trocar-senha/formulario";
import { redefinirSenha } from "./acoes";

export const metadata: Metadata = {
  title: "Criar senha nova",
  // O token esta na URL: nada de mandar a URL inteira como Referer a outro site.
  referrer: "no-referrer",
};

export default async function PaginaRedefinirSenha({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const valido = esquemaTokenRedefinicao.safeParse(token);
  const aberto = valido.success && (await dadosRedefinicao.estaValido(hashDoToken(valido.data)));

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Criar senha nova</h1>
      {aberto ? (
        <FormularioNovaSenha acao={redefinirSenha.bind(null, token)} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Este link expirou ou já foi usado.</p>
          <Link href="/esqueci-senha" className="inline-flex min-h-11 items-center text-sm underline">
            Pedir um link novo
          </Link>
        </div>
      )}
    </main>
  );
}
