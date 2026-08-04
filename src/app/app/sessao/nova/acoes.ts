"use server";

import { redirect } from "next/navigation";

import * as dadosSessao from "@/dados/sessao";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

/**
 * Check-in. E o segundo toque do fluxo: tocar no paciente ja abre a sessao.
 *
 * Nao ha tela de confirmacao entre escolher o paciente e comecar a registrar —
 * o terapeuta esta de pe segurando o celular, e cada toque a mais custa tempo
 * que ele nao tem.
 */
export async function iniciarSessao(pacienteId: string): Promise<void> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) redirect("/app/sessao/nova");

  // Retoma a sessao aberta se houver: recarregar a pagina nao pode gerar
  // check-in duplicado.
  const sessao = await dadosSessao.iniciarOuRetomar(profissional.id, id.data);
  if (!sessao) redirect("/app/sessao/nova");

  redirect(`/app/sessao/${sessao.id}`);
}
