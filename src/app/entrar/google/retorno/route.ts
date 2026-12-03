import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";

import * as dadosProfissional from "@/dados/profissional";
import {
  assinarCadastroPendente,
  COOKIE_CADASTRO,
  COOKIE_FLUXO,
  opcoesCookieGoogle,
  trocarCodigo,
  validarIdToken,
  type IdentidadeGoogle,
} from "@/lib/google";
import { criarSessao } from "@/lib/sessao-login";

const esquemaRetorno = z.object({ code: z.string().min(1).max(2000), state: z.string().min(1).max(200) });
const esquemaFluxo = z.object({ state: z.string(), nonce: z.string(), verificador: z.string() });

/** Uma so saida de erro: o motivo nao ajuda quem entra e ajudaria quem sonda. */
const FALHOU = "/entrar?google=falhou";

/**
 * Volta do Google. Confere o state contra o cookie, troca o codigo, valida o
 * id_token e entao: entra (conta ja ligada), liga e entra (mesmo e-mail com
 * senha), ou manda completar o cadastro (e-mail sem conta).
 */
export async function GET(requisicao: NextRequest) {
  const armazem = await cookies();
  const bruto = armazem.get(COOKIE_FLUXO)?.value;
  // Uso unico: sai antes de qualquer coisa, deu certo ou nao.
  armazem.delete({ name: COOKIE_FLUXO, path: "/entrar/google" });

  const retorno = esquemaRetorno.safeParse(Object.fromEntries(requisicao.nextUrl.searchParams));
  let fluxo: z.infer<typeof esquemaFluxo> | null = null;
  try {
    fluxo = esquemaFluxo.parse(JSON.parse(bruto ?? ""));
  } catch {
    fluxo = null;
  }
  if (!retorno.success || !fluxo || retorno.data.state !== fluxo.state) redirect(FALHOU);

  let identidade: IdentidadeGoogle | null = null;
  try {
    const idToken = await trocarCodigo(retorno.data.code, fluxo.verificador);
    identidade = validarIdToken(idToken, {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      nonce: fluxo.nonce,
      agoraMs: Date.now(),
    });
  } catch (erro) {
    // So a mensagem: nada de token, codigo ou e-mail no log.
    console.error("login google: troca de codigo falhou", erro instanceof Error ? erro.message : "");
  }
  if (!identidade) redirect(FALHOU);

  const ligado = await dadosProfissional.buscarPorGoogleSub(identidade.sub);
  if (ligado) {
    if (!ligado.ativo) redirect(FALHOU);
    await criarSessao(ligado.id);
    redirect("/app");
  }

  // E-mail verificado pelo Google igual ao de uma conta com senha: liga as duas.
  const porEmail = await dadosProfissional.buscarPorEmail(identidade.email);
  if (porEmail) {
    if (!porEmail.ativo || !(await dadosProfissional.vincularGoogle(porEmail.id, identidade.sub))) {
      redirect(FALHOU);
    }
    await criarSessao(porEmail.id);
    redirect("/app");
  }

  armazem.set(COOKIE_CADASTRO, assinarCadastroPendente(identidade, Date.now()), opcoesCookieGoogle("/cadastro"));
  redirect("/cadastro/google");
}
