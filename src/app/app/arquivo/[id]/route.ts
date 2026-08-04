import { z } from "zod";

import * as dadosArquivo from "@/dados/arquivo";
import { obterArmazenamento } from "@/lib/armazenamento";
import { lerSessaoAtual } from "@/lib/sessao-login";

/**
 * Unica saida para foto e assinatura de paciente (regra 9).
 *
 * TUDO QUE DA ERRADO AQUI RESPONDE 404. Sem sessao, sessao invalida, arquivo de
 * outro profissional, id malformado, arquivo sumido do storage — a mesma
 * resposta vazia para todos. Um 403 diria "existe, mas nao e seu", e isso ja e
 * informacao sobre um paciente que nao e do solicitante.
 *
 * ESTA ROTA ESTA FORA DO MATCHER DO MIDDLEWARE, de proposito. Sob o matcher, um
 * pedido sem cookie seria redirecionado para /entrar com 307 antes de chegar
 * aqui — e o comportamento exigido e 404, inclusive em janela anonima.
 *
 * A verificacao de posse e feita por consulta ao banco. A chave tem 256 bits e
 * e impossivel de adivinhar, mas imprevisibilidade nao e autorizacao: uma URL
 * copiada e colada nao pode valer na conta de outra pessoa.
 */

const esquemaChave = z.string().regex(/^[0-9a-f]{64}$/);

const NAO_ENCONTRADO = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(_requisicao: Request, { params }: { params: Promise<{ id: string }> }) {
  const profissional = await lerSessaoAtual();
  if (!profissional) return NAO_ENCONTRADO();

  const { id } = await params;
  const chave = esquemaChave.safeParse(id);
  if (!chave.success) return NAO_ENCONTRADO();

  const arquivo = await dadosArquivo.buscarPorChave(profissional.id, chave.data);
  if (!arquivo) return NAO_ENCONTRADO();

  let bytes: Buffer;
  try {
    bytes = await obterArmazenamento().ler(chave.data);
  } catch {
    // Linha no banco sem objeto no storage. Do lado de fora e indistinguivel de
    // nao existir — e e exatamente isso que se quer mostrar.
    return NAO_ENCONTRADO();
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": arquivo.mime,
      "Content-Length": String(bytes.length),
      // no-store: nem navegador, nem proxy, nem CDN guarda imagem de paciente.
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
