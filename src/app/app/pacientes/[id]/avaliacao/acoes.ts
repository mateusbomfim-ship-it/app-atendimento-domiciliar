"use server";

import { revalidatePath } from "next/cache";

import * as dadosAvaliacao from "@/dados/avaliacao";
import { exigirProfissional } from "@/lib/sessao-login";
import {
  coletarErros,
  esquemaAvaliacaoConclusao,
  esquemaAvaliacaoRascunho,
  esquemaId,
} from "@/lib/validacao";

/**
 * TODA acao deste arquivo comeca por `exigirProfissional()`.
 *
 * Server Action e endpoint POST proprio: o `exigirProfissional()` do layout de
 * /app roda no render da pagina e nao protege estas funcoes. O `profissionalId`
 * sai sempre da sessao, nunca do formulario.
 */

export type EstadoAvaliacao = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  salvoEm?: string;
  concluida?: boolean;
  /** Devolvido nos erros de conclusao: o form usa como defaultValue apos o reset. */
  valores?: ReturnType<typeof conteudoDoFormulario>;
};

function texto(formulario: FormData, campo: string): string {
  return String(formulario.get(campo) ?? "");
}

function conteudoDoFormulario(formulario: FormData) {
  return {
    realizadaEm: texto(formulario, "realizadaEm"),
    demanda: texto(formulario, "demanda"),
    historico: texto(formulario, "historico"),
    observacaoClinica: texto(formulario, "observacaoClinica"),
    hipotese: texto(formulario, "hipotese"),
  };
}

/**
 * Chamada pelo autossave. Nao redireciona nem revalida a rota: recarregar a
 * pagina no meio da digitacao jogaria fora o que ainda nao foi salvo.
 */
export async function salvarRascunho(
  pacienteId: string,
  _anterior: EstadoAvaliacao,
  formulario: FormData,
): Promise<EstadoAvaliacao> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  const dados = esquemaAvaliacaoRascunho.safeParse(conteudoDoFormulario(formulario));
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error) };

  const salva = await dadosAvaliacao.salvarRascunho(profissional.id, id.data, dados.data);

  // null aqui significa paciente de outro profissional OU avaliacao ja
  // concluida — o UPDATE tem `where concluida_em is null`.
  if (!salva) {
    return { erroGeral: "não foi possível salvar: recarregue a página", concluida: true };
  }

  return { salvoEm: salva.atualizadoEm.toISOString() };
}

export async function concluirAvaliacao(
  pacienteId: string,
  _anterior: EstadoAvaliacao,
  formulario: FormData,
): Promise<EstadoAvaliacao> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  const valores = conteudoDoFormulario(formulario);
  const dados = esquemaAvaliacaoConclusao.safeParse(valores);
  if (!dados.success) {
    return {
      errosPorCampo: coletarErros(dados.error),
      erroGeral: "preencha todas as secoes antes de concluir",
      valores,
    };
  }

  // Grava o texto final e marca a conclusao no mesmo comando: nao ha janela em
  // que a avaliacao fique concluida com o conteudo anterior.
  const concluida = await dadosAvaliacao.concluir(profissional.id, id.data, dados.data);
  if (!concluida) return { erroGeral: "avaliação não encontrada", valores };

  revalidatePath(`/app/pacientes/${id.data}`);
  revalidatePath(`/app/pacientes/${id.data}/avaliacao`);
  return { concluida: true };
}

export async function reabrirAvaliacao(pacienteId: string): Promise<void> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return;

  await dadosAvaliacao.reabrir(profissional.id, id.data);

  revalidatePath(`/app/pacientes/${id.data}`);
  revalidatePath(`/app/pacientes/${id.data}/avaliacao`);
}
