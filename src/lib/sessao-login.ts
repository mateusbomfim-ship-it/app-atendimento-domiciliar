/**
 * Sessao de AUTENTICACAO (tabela `sessao_login`).
 * Nao confundir com a sessao terapeutica, que e a tabela `sessao`.
 */

import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import * as dadosSessao from "@/dados/sessao-login";
import {
  DURACAO_SESSAO_SEGUNDOS,
  NOME_COOKIE_SESSAO,
  opcoesCookieSessao,
} from "./cookie-sessao";

const BYTES_TOKEN = 32;

/** Renova a expiracao no banco so quando ja passou pelo menos um dia. */
const RENOVAR_QUANDO_FALTAR_MENOS_DE_MS = (DURACAO_SESSAO_SEGUNDOS - 24 * 60 * 60) * 1000;

export type ProfissionalAutenticado = {
  id: string;
  nome: string;
  email: string;
  /** Senha temporaria: a area logada so leva a /trocar-senha. */
  trocarSenha: boolean;
};

function segredo(): string {
  const valor = process.env.SESSAO_SECRET;
  if (!valor) throw new Error("SESSAO_SECRET nao definida — veja o .env.example");
  return valor;
}

/**
 * HMAC-SHA256, nao Argon2.
 *
 * O token tem 256 bits de entropia vindos do gerador criptografico, entao nao ha
 * o que forcar por dicionario — Argon2 aqui so gastaria ~50ms de CPU em cada
 * request. O que se quer e que o banco guarde algo inutil sozinho: se o dump
 * vazar, as linhas nao contem token utilizavel. A pimenta (`SESSAO_SECRET`) vive
 * fora do banco, entao vazar so o banco nao basta nem para recalcular hashes.
 *
 * O link de "esqueci a senha" usa a mesma funcao, pelo mesmo motivo.
 */
export function hashDoToken(token: string): string {
  return createHmac("sha256", segredo()).update(token).digest("hex");
}

function novaExpiracao(): Date {
  return new Date(Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000);
}

/**
 * Cria a sessao e grava o cookie. So pode ser chamada de Server Action ou Route
 * Handler — o Next nao permite escrever cookie durante o render.
 */
export async function criarSessao(profissionalId: string): Promise<void> {
  const token = randomBytes(BYTES_TOKEN).toString("base64url");

  // O banco recebe o hash. O token em claro so existe nesta funcao e no cookie.
  await dadosSessao.criar(profissionalId, hashDoToken(token), novaExpiracao());
  // Faxina das sessoes vencidas de todos: login e raro o bastante para isso
  // custar nada, e assim nao precisa de agendador.
  await dadosSessao.apagarExpiradas();

  const armazem = await cookies();
  armazem.set(NOME_COOKIE_SESSAO, token, opcoesCookieSessao());
}

/**
 * Resolve a sessao a partir do cookie. Devolve `null` para cookie ausente,
 * token desconhecido, sessao expirada ou profissional desativado — a consulta
 * ja filtra tudo isso no WHERE.
 */
export async function lerSessaoAtual(): Promise<ProfissionalAutenticado | null> {
  const armazem = await cookies();
  const token = armazem.get(NOME_COOKIE_SESSAO)?.value;
  if (!token) return null;

  const sessao = await dadosSessao.buscarValidaPorTokenHash(hashDoToken(token));
  if (!sessao) return null;

  const restante = sessao.expiraEm.getTime() - Date.now();
  if (restante < RENOVAR_QUANDO_FALTAR_MENOS_DE_MS) {
    await dadosSessao.renovar(sessao.id, novaExpiracao());
  }

  return {
    id: sessao.profissionalId,
    nome: sessao.nome,
    email: sessao.email,
    trocarSenha: sessao.trocarSenha,
  };
}

/**
 * Porteiro das paginas autenticadas. Esta funcao — nao o middleware — e a
 * fronteira de autorizacao: e ela que confere o token contra o banco.
 *
 * Senha temporaria tambem para aqui: toda pagina e toda Server Action da area
 * logada passam por esta funcao, entao nenhuma delas funciona antes da troca.
 */
export async function exigirProfissional(): Promise<ProfissionalAutenticado> {
  const profissional = await lerSessaoAtual();
  if (!profissional) redirect("/entrar");
  if (profissional.trocarSenha) redirect("/trocar-senha");
  return profissional;
}

/** Apaga a linha no banco antes do cookie: sessao orfa no banco ainda autentica. */
export async function encerrarSessao(): Promise<void> {
  const armazem = await cookies();
  const token = armazem.get(NOME_COOKIE_SESSAO)?.value;

  if (token) {
    await dadosSessao.apagarPorTokenHash(hashDoToken(token));
  }

  armazem.delete(NOME_COOKIE_SESSAO);
}
