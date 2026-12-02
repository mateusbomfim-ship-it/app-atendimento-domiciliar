"use server";

import { redirect } from "next/navigation";

import * as dadosProfissional from "@/dados/profissional";
import { gerarHash, verificarSenha } from "@/lib/senha";
import { lerSessaoAtual } from "@/lib/sessao-login";
import { coletarErros, esquemaNovaSenha } from "@/lib/validacao";

import type { EstadoNovaSenha } from "./formulario";

/**
 * Troca da senha temporaria. Usa `lerSessaoAtual`, nao `exigirProfissional`:
 * este e justamente o destino para onde `exigirProfissional` manda quem tem
 * senha temporaria — chama-lo aqui seria um redirecionamento em circulo.
 */
export async function trocarSenha(
  _anterior: EstadoNovaSenha,
  formulario: FormData,
): Promise<EstadoNovaSenha> {
  const profissional = await lerSessaoAtual();
  if (!profissional) redirect("/entrar");
  // Sem senha temporaria nao ha troca por aqui: trocar uma senha comum exigiria
  // conferir a atual, e esta tela nao pede.
  if (!profissional.trocarSenha) redirect("/app");

  const dados = esquemaNovaSenha.safeParse({
    senha: formulario.get("senha"),
    confirmacao: formulario.get("confirmacao"),
  });
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error) };

  const atual = await dadosProfissional.buscarPorEmail(profissional.email);
  if (atual && (await verificarSenha(atual.senhaHash, dados.data.senha))) {
    return { errosPorCampo: { senha: "use uma senha diferente da temporária" } };
  }

  await dadosProfissional.definirSenha(profissional.id, await gerarHash(dados.data.senha));

  redirect("/app");
}
