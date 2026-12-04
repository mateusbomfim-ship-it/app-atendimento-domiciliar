"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosSessao from "@/dados/sessao";
import { gerarChave, obterArmazenamento } from "@/lib/armazenamento";
import { ImagemInvalida, processarAssinatura, processarImagem } from "@/lib/imagem";
import { exigirProfissional } from "@/lib/sessao-login";
import {
  coletarErros,
  esquemaEdicaoSessao,
  esquemaId,
  esquemaLegendaFoto,
  esquemaTextosSessao,
} from "@/lib/validacao";

/**
 * TODA acao deste arquivo comeca por `exigirProfissional()`.
 *
 * Server Action e endpoint POST proprio: o `exigirProfissional()` do layout de
 * /app roda no render da pagina e nao protege estas funcoes. O `profissionalId`
 * sai sempre da sessao, nunca do formulario.
 */

export type EstadoSessao = { erroGeral?: string };
export type EstadoEdicao = {
  erroGeral?: string;
  errosPorCampo?: Record<string, string>;
  valores?: Record<string, string>;
};
export type EstadoUpload = { erroGeral?: string; enviadaEm?: number };

function texto(formulario: FormData, campo: string): string {
  return String(formulario.get(campo) ?? "");
}

/**
 * Finaliza a sessao inteira num POST so: o registro de atendimento, as
 * orientacoes para a familia e o check-out.
 *
 * Por que tudo de uma vez, e nao um POST por toque: o terapeuta esta na casa do
 * paciente, e a pesquisa que originou este produto perguntou explicitamente
 * sobre o sinal de internet nessas casas. Uma ida a rede por toque tornaria
 * cada botao lento justo onde a conexao e pior. Os toques mexem so em estado
 * local e no localStorage; a rede e usada uma vez, no fim.
 */
export async function finalizarSessao(
  sessaoId: string,
  _anterior: EstadoSessao,
  formulario: FormData,
): Promise<EstadoSessao> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(sessaoId);
  if (!id.success) return { erroGeral: "sessão não encontrada" };

  const sessao = await dadosSessao.buscarPorId(profissional.id, id.data);
  if (!sessao) return { erroGeral: "sessão não encontrada" };
  if (sessao.checkoutEm) redirect(`/app/sessao/${id.data}`);

  const textos = esquemaTextosSessao.safeParse({
    observacao: texto(formulario, "observacao"),
    orientacaoCasa: texto(formulario, "orientacaoCasa"),
  });
  if (!textos.success) return { erroGeral: "texto longo demais" };

  const finalizada = await dadosSessao.finalizar(profissional.id, id.data, textos.data);
  if (!finalizada) return { erroGeral: "esta sessão já foi finalizada" };

  revalidatePath(`/app/sessao/${id.data}`);
  revalidatePath(`/app/pacientes/${sessao.pacienteId}/sessoes`);
  redirect(`/app/sessao/${id.data}`);
}

/** Corrige texto, data e valor de uma sessao ja finalizada. Fotos tem acoes proprias. */
export async function editarSessao(
  sessaoId: string,
  _anterior: EstadoEdicao,
  formulario: FormData,
): Promise<EstadoEdicao> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(sessaoId);
  if (!id.success) return { erroGeral: "sessão não encontrada" };

  const valores = {
    data: texto(formulario, "data"),
    observacao: texto(formulario, "observacao"),
    orientacaoCasa: texto(formulario, "orientacaoCasa"),
    valor: texto(formulario, "valor"),
  };
  const dados = esquemaEdicaoSessao.safeParse(valores);
  if (!dados.success) return { errosPorCampo: coletarErros(dados.error), valores };

  const sessao = await dadosSessao.buscarPorId(profissional.id, id.data);
  if (!sessao || !(await dadosSessao.editar(profissional.id, id.data, dados.data))) {
    return { erroGeral: "não foi possível editar esta sessão", valores };
  }

  revalidatePath(`/app/sessao/${id.data}`);
  revalidatePath(`/app/pacientes/${sessao.pacienteId}`, "layout");
  revalidatePath("/app");
  redirect(`/app/sessao/${id.data}`);
}

export async function enviarFoto(
  sessaoId: string,
  _anterior: EstadoUpload,
  formulario: FormData,
): Promise<EstadoUpload> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(sessaoId);
  if (!id.success) return { erroGeral: "sessão não encontrada" };

  const arquivo = formulario.get("foto");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erroGeral: "nenhuma imagem selecionada" };
  }

  let processada;
  try {
    // O EXIF morre aqui, antes de qualquer coisa tocar o disco: a camera do
    // celular embute GPS, e o endereco do paciente nao pode vazar dentro do JPEG.
    processada = await processarImagem(Buffer.from(await arquivo.arrayBuffer()));
  } catch (erro) {
    if (erro instanceof ImagemInvalida) return { erroGeral: erro.message };
    throw erro;
  }

  const caminho = gerarChave();

  // Linha primeiro: se o INSERT for recusado (sem consentimento de imagem, cota
  // de 6 cheia, sessao alheia), nenhum byte foi para o disco.
  const foto = await dadosFoto.criar(profissional.id, id.data, {
    caminhoArquivo: caminho,
    // O nome enviado nunca vira caminho — e so rotulo. O caminho e o token acima.
    nomeOriginal: arquivo.name.slice(0, 200),
    tamanhoBytes: processada.tamanhoBytes,
    mime: processada.mime,
  });

  if (!foto) {
    const sessao = await dadosSessao.buscarPorId(profissional.id, id.data);
    if (sessao && !sessao.consentimentoImagemEm) {
      return { erroGeral: "este paciente não tem consentimento de imagem registrado" };
    }
    return { erroGeral: `limite de ${dadosFoto.MAX_FOTOS_POR_SESSAO} fotos por sessão atingido` };
  }

  try {
    await obterArmazenamento().gravar(caminho, processada.bytes, processada.mime);
  } catch (erro) {
    // Sem o arquivo, a linha aponta para o vazio. Desfaz.
    await dadosFoto.remover(profissional.id, foto.id);
    throw erro;
  }

  revalidatePath(`/app/sessao/${id.data}`);
  return { enviadaEm: Date.now() };
}

export async function removerFoto(
  sessaoId: string,
  fotoId: string,
  _anterior: EstadoUpload,
  _formulario: FormData,
): Promise<EstadoUpload> {
  const profissional = await exigirProfissional();

  const daSessao = esquemaId.safeParse(sessaoId);
  const id = esquemaId.safeParse(fotoId);
  if (!daSessao.success || !id.success) return { erroGeral: "foto não encontrada" };

  const apagada = await dadosFoto.remover(profissional.id, id.data);
  if (!apagada) return { erroGeral: "foto não encontrada" };

  // Linha antes do arquivo: arquivo orfao no disco e desperdicio, linha orfa no
  // banco e erro na tela.
  await obterArmazenamento().apagar(apagada.caminho);

  revalidatePath(`/app/sessao/${daSessao.data}`);
  return {};
}

export async function definirLegenda(
  sessaoId: string,
  fotoId: string,
  _anterior: EstadoUpload,
  formulario: FormData,
): Promise<EstadoUpload> {
  const profissional = await exigirProfissional();

  const daSessao = esquemaId.safeParse(sessaoId);
  const id = esquemaId.safeParse(fotoId);
  const legenda = esquemaLegendaFoto.safeParse(texto(formulario, "legenda"));
  if (!daSessao.success || !id.success || !legenda.success) {
    return { erroGeral: "não foi possível salvar a legenda" };
  }

  const alterada = await dadosFoto.definirLegenda(profissional.id, id.data, legenda.data);
  if (!alterada) return { erroGeral: "foto não encontrada" };

  revalidatePath(`/app/sessao/${daSessao.data}`);
  return { enviadaEm: Date.now() };
}

export async function salvarAssinatura(
  sessaoId: string,
  _anterior: EstadoUpload,
  formulario: FormData,
): Promise<EstadoUpload> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(sessaoId);
  const responsavelId = esquemaId.safeParse(texto(formulario, "responsavelId"));
  if (!id.success || !responsavelId.success) return { erroGeral: "selecione quem assinou" };

  const arquivo = formulario.get("assinatura");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erroGeral: "assine antes de salvar" };
  }

  let processada;
  try {
    processada = await processarAssinatura(Buffer.from(await arquivo.arrayBuffer()));
  } catch (erro) {
    if (erro instanceof ImagemInvalida) return { erroGeral: erro.message };
    throw erro;
  }

  const caminho = gerarChave();

  // O responsavel e conferido contra o paciente DESTA sessao dentro do INSERT.
  const assinatura = await dadosAssinatura.criar(
    profissional.id,
    id.data,
    responsavelId.data,
    caminho,
  );
  if (!assinatura) return { erroGeral: "não foi possível registrar a assinatura" };

  try {
    await obterArmazenamento().gravar(caminho, processada.bytes, processada.mime);
  } catch (erro) {
    // Sem o arquivo, a linha aponta para o vazio — e, pela FK RESTRICT, ainda
    // impediria remover o responsavel. Desfaz, como em enviarFoto.
    await dadosAssinatura.remover(profissional.id, assinatura.id);
    throw erro;
  }

  revalidatePath(`/app/sessao/${id.data}`);
  return { enviadaEm: Date.now() };
}

/**
 * "Voltar" na sessao aberta. O cliente so chama quando o rascunho do aparelho
 * esta vazio; o banco confere o que ja foi gravado (foto, assinatura) e so apaga
 * o check-in se nao houver nada. Em qualquer caso volta ao painel.
 */
export async function voltarSemAtender(sessaoId: string, pacienteId: string): Promise<void> {
  const profissional = await exigirProfissional();

  const id = esquemaId.safeParse(sessaoId);
  if (id.success) await dadosSessao.cancelarVazia(profissional.id, id.data);

  // O painel valida de novo que o paciente e deste profissional.
  const paciente = esquemaId.safeParse(pacienteId);
  redirect(paciente.success ? `/app?paciente=${paciente.data}` : "/app");
}
