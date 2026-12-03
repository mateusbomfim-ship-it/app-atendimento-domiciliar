/**
 * Login com conta Google: OpenID Connect, fluxo de codigo com PKCE.
 *
 * Sem biblioteca: o id_token chega direto do endpoint de token do Google, por
 * TLS, na troca do codigo. Nesse caso a especificacao (OIDC Core 3.1.3.7, item
 * 6) aceita o TLS no lugar da verificacao de assinatura. As demais checagens
 * (emissor, destinatario, validade, nonce) ficam em `validarIdToken`.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const URL_AUTORIZACAO = "https://accounts.google.com/o/oauth2/v2/auth";
const URL_TOKEN = "https://oauth2.googleapis.com/token";
const EMISSORES = ["https://accounts.google.com", "accounts.google.com"];

/** Nome dos cookies do fluxo. Nenhum dos dois autentica nada sozinho. */
export const COOKIE_FLUXO = "google_fluxo";
export const COOKIE_CADASTRO = "google_cadastro";
export const DURACAO_COOKIE_SEGUNDOS = 10 * 60;

export type IdentidadeGoogle = { sub: string; email: string; nome: string };

function variavel(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`${nome} não definida — veja o .env.example`);
  return valor;
}

function aleatorio(): string {
  return randomBytes(32).toString("base64url");
}

/** Valores de uso unico do fluxo, guardados no cookie ate o Google devolver. */
export function novoFluxo(): { state: string; nonce: string; verificador: string } {
  return { state: aleatorio(), nonce: aleatorio(), verificador: aleatorio() };
}

export function urlDeLogin(fluxo: { state: string; nonce: string; verificador: string }): string {
  const parametros = new URLSearchParams({
    client_id: variavel("GOOGLE_CLIENT_ID"),
    redirect_uri: variavel("GOOGLE_REDIRECT_URI"),
    response_type: "code",
    scope: "openid email profile",
    state: fluxo.state,
    nonce: fluxo.nonce,
    code_challenge: createHash("sha256").update(fluxo.verificador).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${URL_AUTORIZACAO}?${parametros}`;
}

/** Troca o codigo pelo id_token. Lanca em qualquer resposta que nao seja 200. */
export async function trocarCodigo(codigo: string, verificador: string): Promise<string> {
  const resposta = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: codigo,
      client_id: variavel("GOOGLE_CLIENT_ID"),
      client_secret: variavel("GOOGLE_CLIENT_SECRET"),
      redirect_uri: variavel("GOOGLE_REDIRECT_URI"),
      grant_type: "authorization_code",
      code_verifier: verificador,
    }),
  });
  // Corpo de erro do Google nao vai para log: pode ecoar o codigo.
  if (!resposta.ok) throw new Error(`troca de codigo do Google falhou: HTTP ${resposta.status}`);
  const corpo = z.object({ id_token: z.string() }).parse(await resposta.json());
  return corpo.id_token;
}

const esquemaClaims = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().max(200).optional(),
});

/**
 * Confere as claims do id_token. Devolve `null` para qualquer falha: quem chama
 * so precisa saber que nao da para confiar.
 */
export function validarIdToken(
  idToken: string,
  esperado: { clientId: string; nonce: string; agoraMs: number },
): IdentidadeGoogle | null {
  const partes = idToken.split(".");
  if (partes.length !== 3) return null;

  let bruto: unknown;
  try {
    bruto = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const claims = esquemaClaims.safeParse(bruto);
  if (!claims.success) return null;
  const c = claims.data;

  if (!EMISSORES.includes(c.iss)) return null;
  if (c.aud !== esperado.clientId) return null;
  if (c.exp * 1000 <= esperado.agoraMs) return null;
  if (!iguais(c.nonce, esperado.nonce)) return null;

  return { sub: c.sub, email: c.email.toLowerCase(), nome: c.name?.trim() || "" };
}

function iguais(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function assinatura(conteudo: string): string {
  return createHmac("sha256", variavel("SESSAO_SECRET")).update(`google_cadastro:${conteudo}`).digest("base64url");
}

/**
 * Identidade Google aguardando o cadastro ser completado. Assinada com
 * SESSAO_SECRET: o formulario de cadastro nunca diz qual conta Google e, so o
 * cookie, e um cookie adulterado nao passa daqui.
 */
export function assinarCadastroPendente(identidade: IdentidadeGoogle, agoraMs: number): string {
  const conteudo = Buffer.from(
    JSON.stringify({ ...identidade, exp: agoraMs + DURACAO_COOKIE_SEGUNDOS * 1000 }),
  ).toString("base64url");
  return `${conteudo}.${assinatura(conteudo)}`;
}

const esquemaPendente = z.object({ sub: z.string(), email: z.string(), nome: z.string(), exp: z.number() });

export function lerCadastroPendente(valor: string | undefined, agoraMs = Date.now()): IdentidadeGoogle | null {
  if (!valor) return null;
  const [conteudo, assinado] = valor.split(".");
  if (!conteudo || !assinado || !iguais(assinado, assinatura(conteudo))) return null;

  let bruto: unknown;
  try {
    bruto = JSON.parse(Buffer.from(conteudo, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const pendente = esquemaPendente.safeParse(bruto);
  if (!pendente.success || pendente.data.exp <= agoraMs) return null;
  const { sub, email, nome } = pendente.data;
  return { sub, email, nome };
}

/** Cookies do fluxo: curtos, httpOnly e restritos ao caminho que os le. */
export function opcoesCookieGoogle(path: string) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // lax: o retorno do Google e uma navegacao de topo, que leva cookie lax.
    sameSite: "lax" as const,
    path,
    maxAge: DURACAO_COOKIE_SEGUNDOS,
  };
}
