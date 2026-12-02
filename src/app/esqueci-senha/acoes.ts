"use server";

import { randomBytes } from "node:crypto";

import * as dadosProfissional from "@/dados/profissional";
import * as dadosRedefinicao from "@/dados/redefinicao-senha";
import { enviarEmail } from "@/lib/email";
import { registrarTentativa, verificarLimite } from "@/lib/limite-tentativas";
import { hashDoToken } from "@/lib/sessao-login";
import { coletarErros, esquemaEsqueciSenha } from "@/lib/validacao";

export type EstadoEsqueciSenha = {
  enviado?: boolean;
  errosPorCampo?: Record<string, string>;
  email?: string;
};

const VALIDADE_MS = 30 * 60 * 1000;

/**
 * A resposta e a mesma para e-mail com conta, sem conta, conta desativada e
 * limite estourado. Qualquer diferenca transformaria esta tela num verificador
 * de quem tem cadastro.
 *
 * shortcut: o caminho com conta grava no banco e monta o e-mail, entao demora
 * alguns ms a mais que o sem conta. Com provedor real, mover o envio para fora
 * da requisicao (fila) antes de abrir para muitos usuarios.
 */
export async function pedirRedefinicao(
  _anterior: EstadoEsqueciSenha,
  formulario: FormData,
): Promise<EstadoEsqueciSenha> {
  const dados = esquemaEsqueciSenha.safeParse({ email: formulario.get("email") });
  if (!dados.success) {
    return { errosPorCampo: coletarErros(dados.error), email: String(formulario.get("email") ?? "") };
  }
  const { email } = dados.data;

  // Mesmo limite do login (5 por 15 min), em chave separada para um nao gastar o outro.
  const chaveLimite = `redefinir:${email}`;
  if (verificarLimite(chaveLimite).bloqueado) return { enviado: true };
  registrarTentativa(chaveLimite);

  const profissional = await dadosProfissional.buscarPorEmail(email);
  if (profissional?.ativo) {
    const base = process.env.APP_URL;
    if (!base) throw new Error("APP_URL não definida — veja o .env.example");

    const token = randomBytes(32).toString("base64url");
    await dadosRedefinicao.criar(
      profissional.id,
      hashDoToken(token),
      new Date(Date.now() + VALIDADE_MS),
    );

    await enviarEmail({
      para: profissional.email,
      assunto: "Redefinição de senha",
      texto:
        `Recebemos um pedido para redefinir a senha da sua conta.\n\n` +
        `Para criar uma senha nova, abra o link abaixo. Ele vale por 30 minutos e funciona uma vez:\n` +
        `${base}/redefinir-senha/${token}\n\n` +
        `Se não foi você, ignore este e-mail: sua senha atual continua valendo.`,
    });
  }

  return { enviado: true };
}
