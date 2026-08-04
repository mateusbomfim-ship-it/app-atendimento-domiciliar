import { NextResponse, type NextRequest } from "next/server";

import {
  NOME_COOKIE_SESSAO,
  DURACAO_SESSAO_SEGUNDOS,
  opcoesCookieSessao,
} from "@/lib/cookie-sessao";

/**
 * ISTO NAO E A FRONTEIRA DE AUTORIZACAO.
 *
 * O middleware roda no Edge e nao alcanca o Postgres, entao tudo que ele sabe e
 * se existe um cookie com aquele nome — nao se o token e valido, nao se expirou,
 * nao se a conta continua ativa. Um cookie forjado com valor qualquer passa
 * daqui. Quem barra de verdade e `exigirProfissional()` no layout de /app, que
 * confere o token contra o banco.
 *
 * O papel deste arquivo e economia: evitar renderizar a area logada para quem
 * obviamente nao esta logado, e reemitir o maxAge do cookie (o render de um
 * Server Component nao pode gravar cookie, o middleware pode).
 *
 * Autorizacao que morasse so aqui sumiria junto com o middleware — foi
 * exatamente esse o buraco do CVE-2025-29927, em que um header conseguia
 * pular a execucao dele.
 */
export function middleware(requisicao: NextRequest) {
  const token = requisicao.cookies.get(NOME_COOKIE_SESSAO)?.value;

  if (!token) {
    const destino = new URL("/entrar", requisicao.url);
    return NextResponse.redirect(destino);
  }

  // Sessao deslizante: cada acesso empurra a validade do cookie no navegador
  // para 30 dias a frente. A validade no banco e renovada em lerSessaoAtual().
  const resposta = NextResponse.next();
  resposta.cookies.set(NOME_COOKIE_SESSAO, token, {
    ...opcoesCookieSessao(),
    maxAge: DURACAO_SESSAO_SEGUNDOS,
  });
  return resposta;
}

export const config = {
  matcher: ["/app/:path*"],
};
