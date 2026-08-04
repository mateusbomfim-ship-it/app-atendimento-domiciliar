import { z } from "zod";

import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import { lerArquivo } from "@/lib/arquivos";
import { lerSessaoAtual } from "@/lib/sessao-login";

/**
 * Unica porta de saida para foto e assinatura (regra 9).
 *
 * Nada disso mora em /public. O identificador de 64 hex ja e imprevisivel, mas
 * imprevisibilidade nao e autorizacao: a consulta confere que o arquivo pertence
 * a um paciente DO PROFISSIONAL LOGADO antes de responder. Um caminho vazado
 * numa conversa nao vale nada na conta de outra pessoa.
 *
 * Arquivo inexistente, arquivo de outro profissional e caminho malformado dao
 * todos 404 — a rota nao serve de sonda para descobrir o que existe.
 */

const esquemaCaminho = z.string().regex(/^[0-9a-f]{64}$/);

export async function GET(
  _requisicao: Request,
  { params }: { params: Promise<{ caminho: string }> },
) {
  const profissional = await lerSessaoAtual();
  if (!profissional) return new Response(null, { status: 404 });

  const { caminho } = await params;
  const validado = esquemaCaminho.safeParse(caminho);
  if (!validado.success) return new Response(null, { status: 404 });

  const foto = await dadosFoto.buscarPorCaminho(profissional.id, validado.data);
  const assinatura = foto
    ? null
    : await dadosAssinatura.buscarPorCaminho(profissional.id, validado.data);

  if (!foto && !assinatura) return new Response(null, { status: 404 });

  let bytes: Buffer;
  try {
    bytes = await lerArquivo(validado.data);
  } catch {
    // Linha no banco sem arquivo em disco. Logar so o id nao ajuda a diagnosticar
    // e o caminho e material sensivel — 404 e a resposta honesta para quem pede.
    return new Response(null, { status: 404 });
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": foto?.mime ?? "image/png",
      "Content-Length": String(bytes.length),
      // private: nenhum proxy ou CDN no caminho pode guardar imagem de paciente.
      "Cache-Control": "private, max-age=3600, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
