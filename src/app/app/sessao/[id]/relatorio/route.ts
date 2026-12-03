import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosProfissional from "@/dados/profissional";
import * as dadosRegistro from "@/dados/registro";
import type { RegistroComObjetivo } from "@/dados/registro";
import * as dadosSessao from "@/dados/sessao";
import { obterArmazenamento } from "@/lib/armazenamento";
import { ESCALA } from "@/lib/evolucao";
import { formatarData, paraCampoData } from "@/lib/formato";
import { fotoParaRelatorio } from "@/lib/imagem";
import { gerarRelatorioPdf, type ObjetivoRelatorio } from "@/lib/relatorio-pdf";
import { lerSessaoAtual } from "@/lib/sessao-login";
import { ESPECIALIDADES, esquemaId } from "@/lib/validacao";

/**
 * PDF do relatorio de uma sessao finalizada, so para o dono (regra 9).
 *
 * Mesma postura da rota de arquivo: tudo que da errado e 404 — sem sessao, id
 * malformado, sessao de outro profissional ou ainda aberta. O PDF nunca vai
 * para o storage nem ganha URL publica; e gerado a cada pedido.
 */

const NAO_ENCONTRADO = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function duracao(inicio: Date, fim: Date): string {
  const minutos = Math.max(0, Math.round((fim.getTime() - inicio.getTime()) / 60_000));
  if (minutos < 60) return `${minutos} min`;
  return `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`;
}

function objetivo(r: RegistroComObjetivo): ObjetivoRelatorio {
  const { min, max, rotulo } = ESCALA[r.tipoMedida];
  const valor = Number(r.valor);
  const meta = r.metaValor === null ? null : Number(r.metaValor);
  const naEscala = (v: number) => (v - min) / (max - min);
  // Sim/nao nao tem barra nem meta a mostrar: a meta e sempre "Sim".
  const binario = r.tipoMedida === "binario";
  return {
    descricao: r.descricao,
    resultado: rotulo(valor),
    meta: binario || meta === null ? null : rotulo(meta),
    minimo: binario ? null : rotulo(min),
    maximo: binario ? null : rotulo(max),
    progresso: binario ? null : naEscala(valor),
    posicaoMeta: binario || meta === null ? null : naEscala(meta),
    atingiu: valor >= (meta ?? max),
    nota: r.nota,
  };
}

export async function GET(_requisicao: Request, { params }: { params: Promise<{ id: string }> }) {
  const autenticado = await lerSessaoAtual();
  if (!autenticado) return NAO_ENCONTRADO();

  const id = esquemaId.safeParse((await params).id);
  if (!id.success) return NAO_ENCONTRADO();

  const sessao = await dadosSessao.buscarPorId(autenticado.id, id.data);
  // Relatorio de sessao aberta mudaria depois de enviado a familia.
  if (!sessao?.checkoutEm) return NAO_ENCONTRADO();

  const [profissional, registros, fotos, assinaturas] = await Promise.all([
    dadosProfissional.buscarPorId(autenticado.id),
    dadosRegistro.listarPorSessao(autenticado.id, sessao.id),
    // Autorizacao revogada: as fotos continuam guardadas, mas nao saem no relatorio.
    sessao.consentimentoImagemEm ? dadosFoto.listarPorSessao(autenticado.id, sessao.id) : [],
    dadosAssinatura.listarPorSessao(autenticado.id, sessao.id),
  ]);
  if (!profissional) return NAO_ENCONTRADO();

  // Arquivo que sumiu do storage some do relatorio, em vez de derrubar o PDF.
  const armazenamento = obterArmazenamento();
  const ler = async <T,>(chave: string, converter: (b: Buffer) => Promise<T>): Promise<T | null> => {
    try {
      return await converter(await armazenamento.ler(chave));
    } catch {
      console.error(`[relatorio] arquivo ilegivel na sessao ${sessao.id}`);
      return null;
    }
  };
  const [imagensFotos, imagensAssinaturas] = await Promise.all([
    Promise.all(fotos.map(async (f) => ({ bytes: await ler(f.caminhoArquivo, fotoParaRelatorio), legenda: f.legenda }))),
    Promise.all(
      assinaturas.map(async (a) => ({
        bytes: await ler(a.caminhoArquivo, async (b) => b),
        nome: a.responsavelNome ?? "Responsável",
        quando: `${formatarData(a.assinadoEm)} às ${horario(a.assinadoEm)}`,
      })),
    ),
  ]);

  const pdf = await gerarRelatorioPdf({
    profissional: {
      nome: profissional.nome,
      especialidade:
        profissional.especialidade === "outro" && profissional.especialidadeOutra
          ? profissional.especialidadeOutra
          : ESPECIALIDADES[profissional.especialidade],
      registroConselho: profissional.registroConselho,
    },
    paciente: sessao.pacienteNome ?? "(anonimizado)",
    dataExtenso: sessao.checkinEm.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }),
    data: formatarData(sessao.checkinEm),
    entrada: horario(sessao.checkinEm),
    saida: horario(sessao.checkoutEm),
    duracao: duracao(sessao.checkinEm, sessao.checkoutEm),
    objetivos: registros.map(objetivo),
    observacao: sessao.observacao,
    orientacaoCasa: sessao.orientacaoCasa,
    fotos: imagensFotos.flatMap((f) => (f.bytes ? [{ bytes: f.bytes, legenda: f.legenda }] : [])),
    assinaturas: imagensAssinaturas.flatMap((a) => (a.bytes ? [{ ...a, bytes: a.bytes }] : [])),
    geradoEm: formatarData(new Date()),
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      // Nome do arquivo so com a data: nada do paciente no historico de downloads.
      "Content-Disposition": `attachment; filename="relatorio-sessao-${paraCampoData(sessao.checkinEm)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
