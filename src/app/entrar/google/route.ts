import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { COOKIE_FLUXO, novoFluxo, opcoesCookieGoogle, urlDeLogin } from "@/lib/google";

/** Inicio do login com Google: guarda state, nonce e PKCE e manda para o Google. */
export async function GET() {
  const fluxo = novoFluxo();
  let destino: string;
  try {
    destino = urlDeLogin(fluxo);
  } catch (erro) {
    // Variavel de ambiente faltando: o motivo vai para o log, a pessoa ve a falha generica.
    console.error("login google:", erro instanceof Error ? erro.message : "");
    redirect("/entrar?google=falhou");
  }
  const armazem = await cookies();
  armazem.set(COOKIE_FLUXO, JSON.stringify(fluxo), opcoesCookieGoogle("/entrar/google"));
  redirect(destino);
}
