/**
 * Constantes do cookie de sessao, isoladas de proposito.
 *
 * O middleware roda no runtime Edge e precisa do nome e das opcoes do cookie,
 * mas nao pode carregar `node:crypto` nem o driver `pg`. Se estes valores
 * morassem em `sessao-login.ts`, importa-los no middleware arrastaria o modulo
 * inteiro junto e quebraria o build. Este arquivo nao importa nada.
 */

export const NOME_COOKIE_SESSAO = "sessao_login";

export const DURACAO_SESSAO_DIAS = 30;
export const DURACAO_SESSAO_SEGUNDOS = DURACAO_SESSAO_DIAS * 24 * 60 * 60;

export function opcoesCookieSessao() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: DURACAO_SESSAO_SEGUNDOS,
  };
}
