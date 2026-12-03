/**
 * Constantes do cookie de sessao, isoladas de proposito.
 *
 * O proxy (src/proxy.ts) precisa so do nome e das opcoes do cookie. Se estes
 * valores morassem em `sessao-login.ts`, importa-los no proxy arrastaria junto
 * o driver `pg` e o acesso ao banco, que ele de proposito nao usa. Este arquivo
 * nao importa nada.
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
