"use server";

import { redirect } from "next/navigation";

import * as dadosRedefinicao from "@/dados/redefinicao-senha";
import { gerarHash } from "@/lib/senha";
import { hashDoToken } from "@/lib/sessao-login";
import { coletarErros, esquemaNovaSenha, esquemaTokenRedefinicao } from "@/lib/validacao";

import type { EstadoNovaSenha } from "../../trocar-senha/formulario";

const LINK_INVALIDO = "este link expirou ou já foi usado. Peça um novo em \"Esqueci a senha\".";

export async function redefinirSenha(
  token: string,
  _anterior: EstadoNovaSenha,
  formulario: FormData,
): Promise<EstadoNovaSenha> {
  const valido = esquemaTokenRedefinicao.safeParse(token);
  if (!valido.success) return { erroGeral: LINK_INVALIDO };

  const dados = esquemaNovaSenha.safeParse({
    senha: formulario.get("senha"),
    confirmacao: formulario.get("confirmacao"),
  });
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error) };

  // Consumir o token, gravar a senha e derrubar as sessoes e uma transacao so.
  const redefinida = await dadosRedefinicao.redefinir(
    hashDoToken(valido.data),
    await gerarHash(dados.data.senha),
  );
  if (!redefinida) return { erroGeral: LINK_INVALIDO };

  redirect("/entrar?senha=redefinida");
}
