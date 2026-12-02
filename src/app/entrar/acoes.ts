"use server";

import { redirect } from "next/navigation";

import * as dadosProfissional from "@/dados/profissional";
import { limparTentativas, registrarTentativa, verificarLimite } from "@/lib/limite-tentativas";
import { gastarTempoDeVerificacao, verificarSenha } from "@/lib/senha";
import { criarSessao } from "@/lib/sessao-login";
import { esquemaEntrar } from "@/lib/validacao";

export type EstadoEntrar = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  email?: string;
};

/**
 * Uma unica frase para todos os desfechos de falha: e-mail sem conta, senha
 * errada e conta desativada respondem igual. Qualquer variacao transforma o
 * formulario num verificador de quais e-mails tem cadastro.
 */
const FALHA = "e-mail ou senha inválidos";

export async function entrar(_anterior: EstadoEntrar, formulario: FormData): Promise<EstadoEntrar> {
  const bruto = { email: formulario.get("email"), senha: formulario.get("senha") };
  const resultado = esquemaEntrar.safeParse(bruto);
  const emailDigitado = String(bruto.email ?? "");

  if (!resultado.success) {
    const errosPorCampo: Record<string, string> = {};
    for (const problema of resultado.error.issues) {
      const campo = String(problema.path[0] ?? "");
      errosPorCampo[campo] ??= problema.message;
    }
    return { errosPorCampo, email: emailDigitado };
  }

  const { email, senha } = resultado.data;

  // Antes de qualquer Argon2: o limite tambem protege a CPU. Sem ele, cada
  // tentativa custaria ~50ms de processamento a pedido de quem esta atacando.
  const limite = verificarLimite(email);
  if (limite.bloqueado) {
    const minutos = Math.ceil(limite.liberaEmSegundos / 60);
    return {
      erroGeral: `muitas tentativas para este e-mail. Tente novamente em ${minutos} minuto(s).`,
      email: emailDigitado,
    };
  }

  // Sem nenhum await entre verificar e contar: e isso que impede pedidos
  // simultaneos de passarem juntos pela verificacao.
  registrarTentativa(email);

  const profissional = await dadosProfissional.buscarPorEmail(email);

  if (!profissional) {
    // Gasta o mesmo tempo de um Argon2 real. Sem isto, a resposta rapida para
    // e-mail inexistente denuncia a ausencia da conta pelo relogio, e a
    // mensagem generica acima nao serve de nada.
    await gastarTempoDeVerificacao(senha);
    return { erroGeral: FALHA, email: emailDigitado };
  }

  const senhaConfere = await verificarSenha(profissional.senhaHash, senha);

  if (!senhaConfere || !profissional.ativo) {
    return { erroGeral: FALHA, email: emailDigitado };
  }

  limparTentativas(email);
  await criarSessao(profissional.id);

  redirect("/app");
}
