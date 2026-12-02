"use server";

import { redirect } from "next/navigation";

import * as dadosProfissional from "@/dados/profissional";
import { EmailJaCadastrado } from "@/lib/erros";
import { gerarHash } from "@/lib/senha";
import { criarSessao } from "@/lib/sessao-login";
import { esquemaCadastro } from "@/lib/validacao";

export type EstadoCadastro = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  valores?: Record<string, string>;
};

export async function cadastrar(
  _anterior: EstadoCadastro,
  formulario: FormData,
): Promise<EstadoCadastro> {
  const bruto = {
    nome: formulario.get("nome"),
    registroConselho: formulario.get("registroConselho"),
    especialidade: formulario.get("especialidade"),
    especialidadeOutra: formulario.get("especialidadeOutra"),
    email: formulario.get("email"),
    senha: formulario.get("senha"),
  };

  const resultado = esquemaCadastro.safeParse(bruto);

  // Devolve os valores digitados para nao apagar o formulario, menos a senha.
  const valores = {
    nome: String(bruto.nome ?? ""),
    registroConselho: String(bruto.registroConselho ?? ""),
    especialidade: String(bruto.especialidade ?? ""),
    especialidadeOutra: String(bruto.especialidadeOutra ?? ""),
    email: String(bruto.email ?? ""),
  };

  if (!resultado.success) {
    const errosPorCampo: Record<string, string> = {};
    for (const problema of resultado.error.issues) {
      const campo = String(problema.path[0] ?? "");
      errosPorCampo[campo] ??= problema.message;
    }
    return { errosPorCampo, valores };
  }

  const dados = resultado.data;

  try {
    const profissional = await dadosProfissional.criar({
      nome: dados.nome,
      registroConselho: dados.registroConselho,
      especialidade: dados.especialidade,
      especialidadeOutra: dados.especialidadeOutra,
      email: dados.email,
      senhaHash: await gerarHash(dados.senha),
    });

    await criarSessao(profissional.id);
  } catch (erro) {
    if (erro instanceof EmailJaCadastrado) {
      return { errosPorCampo: { email: "este e-mail já tem conta" }, valores };
    }
    throw erro;
  }

  // Fora do try: redirect() sinaliza por excecao e seria engolido pelo catch.
  redirect("/app");
}
