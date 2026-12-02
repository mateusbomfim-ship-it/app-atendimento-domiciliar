"use server";

import { revalidatePath } from "next/cache";

import * as dadosObjetivo from "@/dados/objetivo";
import { exigirProfissional } from "@/lib/sessao-login";
import {
  coletarErros,
  esquemaId,
  esquemaObjetivo,
  esquemaStatusObjetivo,
  MAX_OBJETIVOS_ATIVOS,
} from "@/lib/validacao";

/**
 * TODA acao deste arquivo comeca por `exigirProfissional()`.
 *
 * Server Action e endpoint POST proprio: o `exigirProfissional()` do layout de
 * /app roda no render da pagina e nao protege estas funcoes. O `profissionalId`
 * sai sempre da sessao, nunca do formulario.
 */

export type EstadoObjetivo = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  valores?: Record<string, string>;
};

function texto(formulario: FormData, campo: string): string {
  return String(formulario.get(campo) ?? "");
}

function revalidar(pacienteId: string): void {
  revalidatePath(`/app/pacientes/${pacienteId}`);
  revalidatePath(`/app/pacientes/${pacienteId}/objetivos`);
  revalidatePath(`/app/pacientes/${pacienteId}/avaliacao`);
}

export async function criarObjetivo(
  pacienteId: string,
  _anterior: EstadoObjetivo,
  formulario: FormData,
): Promise<EstadoObjetivo> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  const valores = {
    descricao: texto(formulario, "descricao"),
    tipoMedida: texto(formulario, "tipoMedida"),
    metaValor: texto(formulario, "metaValor"),
  };

  const dados = esquemaObjetivo.safeParse(valores);
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error), valores };

  const criado = await dadosObjetivo.criar(profissional.id, id.data, dados.data);

  // null tem duas causas: paciente de outro profissional, ou cota de ativos
  // cheia. Contar aqui so serve para escolher a mensagem — a regra em si ja foi
  // aplicada dentro do INSERT.
  if (!criado) {
    const ativos = await dadosObjetivo.contarAtivos(profissional.id, id.data);
    if (ativos >= MAX_OBJETIVOS_ATIVOS) {
      return {
        erroGeral: `limite de ${MAX_OBJETIVOS_ATIVOS} objetivos ativos atingido — conclua ou suspenda algum antes`,
        valores,
      };
    }
    return { erroGeral: "paciente não encontrado", valores };
  }

  revalidar(id.data);
  return {};
}

export async function atualizarObjetivo(
  pacienteId: string,
  objetivoId: string,
  _anterior: EstadoObjetivo,
  formulario: FormData,
): Promise<EstadoObjetivo> {
  const profissional = await exigirProfissional();

  const doPaciente = esquemaId.safeParse(pacienteId);
  const id = esquemaId.safeParse(objetivoId);
  if (!doPaciente.success || !id.success) return { erroGeral: "objetivo não encontrado" };

  const valores = {
    descricao: texto(formulario, "descricao"),
    tipoMedida: texto(formulario, "tipoMedida"),
    metaValor: texto(formulario, "metaValor"),
  };

  const dados = esquemaObjetivo.safeParse(valores);
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error), valores };

  const atualizado = await dadosObjetivo.atualizar(profissional.id, id.data, dados.data);
  if (!atualizado) {
    // null tem duas causas; existir e ser do profissional so sobra a do tipo.
    const atual = await dadosObjetivo.buscarPorId(profissional.id, id.data);
    if (atual && atual.tipoMedida !== dados.data.tipoMedida) {
      return {
        errosPorCampo: {
          tipoMedida: "este objetivo já tem medições: o tipo de medida não pode mudar",
        },
        valores,
      };
    }
    return { erroGeral: "objetivo não encontrado", valores };
  }

  revalidar(doPaciente.data);
  return {};
}

export async function alterarStatusObjetivo(
  pacienteId: string,
  objetivoId: string,
  _anterior: EstadoObjetivo,
  formulario: FormData,
): Promise<EstadoObjetivo> {
  const profissional = await exigirProfissional();

  const doPaciente = esquemaId.safeParse(pacienteId);
  const id = esquemaId.safeParse(objetivoId);
  const status = esquemaStatusObjetivo.safeParse(texto(formulario, "status"));
  if (!doPaciente.success || !id.success || !status.success) {
    return { erroGeral: "não foi possível mudar o status" };
  }

  const alterado = await dadosObjetivo.alterarStatus(profissional.id, id.data, status.data);

  // Reativar tambem passa pelo limite de 8 — e a causa provavel do null quando
  // o destino e 'ativo'.
  if (!alterado) {
    if (status.data === "ativo") {
      return {
        erroGeral: `limite de ${MAX_OBJETIVOS_ATIVOS} objetivos ativos atingido — não da para reativar agora`,
      };
    }
    return { erroGeral: "objetivo não encontrado" };
  }

  revalidar(doPaciente.data);
  return {};
}

/**
 * Recebe o id de um objetivo e a direcao. A nova ordem completa e calculada
 * aqui, a partir da lista que esta no banco, e gravada numa query so — o cliente
 * nao envia posicao, so diz qual item mexeu e para onde.
 */
export async function moverObjetivo(
  pacienteId: string,
  objetivoId: string,
  direcao: "cima" | "baixo",
): Promise<void> {
  const profissional = await exigirProfissional();

  const doPaciente = esquemaId.safeParse(pacienteId);
  const id = esquemaId.safeParse(objetivoId);
  if (!doPaciente.success || !id.success) return;

  const objetivos = await dadosObjetivo.listarPorPaciente(profissional.id, doPaciente.data);
  // A tela so ordena os ativos: troca com o ativo vizinho, nao com um encerrado
  // que esteja entre eles, e os encerrados ficam onde estao.
  const ativos = objetivos.filter((objetivo) => objetivo.status === "ativo").map((objetivo) => objetivo.id);
  const posicao = ativos.indexOf(id.data);
  if (posicao === -1) return;

  const destino = direcao === "cima" ? posicao - 1 : posicao + 1;
  if (destino < 0 || destino >= ativos.length) return;

  [ativos[posicao], ativos[destino]] = [ativos[destino], ativos[posicao]];
  let proximoAtivo = 0;
  const ids = objetivos.map((objetivo) => (objetivo.status === "ativo" ? ativos[proximoAtivo++] : objetivo.id));

  await dadosObjetivo.reordenar(profissional.id, doPaciente.data, ids);

  revalidar(doPaciente.data);
}
