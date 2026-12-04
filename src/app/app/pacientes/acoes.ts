"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ErroBanco } from "@/dados/consulta";
import * as dadosPaciente from "@/dados/paciente";
import * as dadosResponsavel from "@/dados/responsavel";
import { obterArmazenamento } from "@/lib/armazenamento";
import { exigirProfissional } from "@/lib/sessao-login";
import {
  coletarErros,
  esquemaConsentimento,
  esquemaId,
  esquemaPaciente,
  esquemaResponsavel,
} from "@/lib/validacao";

/**
 * TODA acao deste arquivo comeca por `exigirProfissional()`.
 *
 * Server Action e um endpoint POST proprio, invocavel diretamente por quem
 * souber o id dela. O `exigirProfissional()` do layout de /app roda no render da
 * pagina e NAO protege estas funcoes — cada uma precisa se defender sozinha.
 *
 * O `profissionalId` sai sempre da sessao, nunca do formulario. Nenhuma acao
 * daqui aceita um id de profissional como parametro.
 */

export type EstadoFormulario = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  valores?: Record<string, string>;
};

function texto(formulario: FormData, campo: string): string {
  return String(formulario.get(campo) ?? "");
}

export async function criarPaciente(
  _anterior: EstadoFormulario,
  formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const valores = {
    nome: texto(formulario, "nome"),
    dataNascimento: texto(formulario, "dataNascimento"),
    endereco: texto(formulario, "endereco"),
    valorSessao: texto(formulario, "valorSessao"),
    autorizaImagem: texto(formulario, "autorizaImagem"),
  };

  const dados = esquemaPaciente.safeParse(valores);
  const consentimento = esquemaConsentimento.safeParse(formulario.get("consentimento"));

  if (!dados.success || !consentimento.success) {
    const errosPorCampo = dados.success ? {} : coletarErros(dados.error);
    if (!consentimento.success) {
      errosPorCampo.consentimento = consentimento.error.issues[0].message;
    }
    return { errosPorCampo, valores };
  }

  const paciente = await dadosPaciente.criar(profissional.id, dados.data);

  revalidatePath("/app/pacientes");
  redirect(`/app/pacientes/${paciente.id}`);
}

export async function atualizarPaciente(
  pacienteId: string,
  _anterior: EstadoFormulario,
  formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  const valores = {
    nome: texto(formulario, "nome"),
    dataNascimento: texto(formulario, "dataNascimento"),
    endereco: texto(formulario, "endereco"),
    valorSessao: texto(formulario, "valorSessao"),
    autorizaImagem: texto(formulario, "autorizaImagem"),
  };

  const dados = esquemaPaciente.safeParse(valores);
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error), valores };

  // null aqui significa "nao existe OU nao e seu" — os dois viram a mesma
  // resposta, para a tela nao servir de sonda de existencia de id.
  const atualizado = await dadosPaciente.atualizar(profissional.id, id.data, dados.data);
  if (!atualizado) return { erroGeral: "paciente não encontrado" };

  revalidatePath("/app/pacientes");
  revalidatePath(`/app/pacientes/${id.data}`);
  redirect(`/app/pacientes/${id.data}`);
}

export async function alternarSituacaoPaciente(pacienteId: string, formulario: FormData) {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return;

  // Paciente nunca e apagado: so sai e volta de circulacao.
  if (texto(formulario, "acao") === "reativar") {
    await dadosPaciente.reativar(profissional.id, id.data);
  } else {
    await dadosPaciente.inativar(profissional.id, id.data);
  }

  revalidatePath("/app/pacientes");
  revalidatePath(`/app/pacientes/${id.data}`);
}

/**
 * ANONIMIZACAO (regra 12). Nao ha volta: o nome, o endereco e os contatos do
 * responsavel sao apagados, e as fotos e assinaturas saem do storage.
 *
 * A tela exige que o profissional digite ANONIMIZAR. Nao e cerimonia: a
 * operacao e irreversivel e fica ao lado de "Inativar", que e reversivel — sem
 * uma barreira que obrigue a ler, o toque errado custa um prontuario.
 */
export async function anonimizarPaciente(
  pacienteId: string,
  _anterior: EstadoFormulario,
  formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  if (texto(formulario, "confirmacao").trim().toUpperCase() !== "ANONIMIZAR") {
    return { erroGeral: 'digite ANONIMIZAR para confirmar' };
  }

  const { anonimizado, chavesParaApagar } = await dadosPaciente.anonimizar(
    profissional.id,
    id.data,
  );
  if (!anonimizado) return { erroGeral: "paciente não encontrado ou já anonimizado" };

  await apagarArquivos(id.data, chavesParaApagar);

  revalidatePath("/app/pacientes");
  revalidatePath(`/app/pacientes/${id.data}`);
  redirect(`/app/pacientes/${id.data}`);
}

/**
 * EXCLUSAO FISICA (regra 12): apaga o prontuario inteiro e os arquivos.
 * Dupla confirmacao conferida AQUI, nao so na tela: a caixa de ciencia e a
 * palavra EXCLUIR precisam vir juntas, mesmo numa chamada direta da action.
 */
export async function excluirPaciente(
  pacienteId: string,
  _anterior: EstadoFormulario,
  formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  if (texto(formulario, "ciente") !== "sim") {
    return { erroGeral: "marque que entende que o prontuário será apagado" };
  }
  if (texto(formulario, "confirmacao").trim().toUpperCase() !== "EXCLUIR") {
    return { erroGeral: "digite EXCLUIR para confirmar" };
  }

  const { excluido, chavesParaApagar } = await dadosPaciente.excluirFisicamente(
    profissional.id,
    id.data,
  );
  if (!excluido) return { erroGeral: "paciente não encontrado" };

  await apagarArquivos(id.data, chavesParaApagar);

  revalidatePath("/app");
  revalidatePath("/app/pacientes");
  redirect("/app/pacientes");
}

/**
 * O banco ja esta consistente quando isto roda. Os bytes saem um por um: falhar
 * aqui deixa arquivo orfao, que `npm run arquivos:orfaos` recolhe depois — bem
 * melhor do que reverter a operacao por causa de um erro de storage.
 */
async function apagarArquivos(pacienteId: string, chaves: string[]) {
  const armazenamento = obterArmazenamento();
  for (const chave of chaves) {
    try {
      await armazenamento.apagar(chave);
    } catch {
      console.error(`[armazenamento] falha ao apagar arquivo do paciente ${pacienteId}`);
    }
  }
}

export async function adicionarResponsavel(
  pacienteId: string,
  _anterior: EstadoFormulario,
  formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(pacienteId);
  if (!id.success) return { erroGeral: "paciente não encontrado" };

  const valores = {
    nome: texto(formulario, "nome"),
    telefone: texto(formulario, "telefone"),
    parentesco: texto(formulario, "parentesco"),
  };

  const dados = esquemaResponsavel.safeParse(valores);
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error), valores };

  const criado = await dadosResponsavel.criar(profissional.id, id.data, dados.data);
  if (!criado) return { erroGeral: "paciente não encontrado", valores };

  revalidatePath(`/app/pacientes/${id.data}`);
  return {};
}

// Os dois ids vem por bind() no cliente, entao chegam antes do par
// (estado anterior, formulario) que o useActionState passa.
export async function removerResponsavel(
  responsavelId: string,
  pacienteId: string,
  _anterior: EstadoFormulario,
  _formulario: FormData,
): Promise<EstadoFormulario> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(responsavelId);
  const doPaciente = esquemaId.safeParse(pacienteId);
  if (!id.success || !doPaciente.success) return { erroGeral: "responsável não encontrado" };

  try {
    await dadosResponsavel.remover(profissional.id, id.data);
  } catch (erro) {
    // 23503 = foreign_key_violation: o responsavel ja assinou alguma sessao e a
    // assinatura precisa continuar apontando para quem assinou.
    if (erro instanceof ErroBanco && erro.codigo === "23503") {
      return {
        erroGeral: "este responsável já assinou uma sessão e não pode ser removido",
      };
    }
    throw erro;
  }

  revalidatePath(`/app/pacientes/${doPaciente.data}`);
  return {};
}
