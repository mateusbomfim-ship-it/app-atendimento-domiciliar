/**
 * Rascunho da sessao no localStorage.
 *
 * ISTO E DADO DE SAUDE GUARDADO NO APARELHO. Existe por um motivo estreito: o
 * terapeuta esta de pe, no celular, e a aba pode fechar, o navegador pode
 * recarregar, uma ligacao pode entrar. Perder quatro medicoes por causa disso e
 * inaceitavel; a alternativa seria uma ida a rede por toque, dentro de uma casa
 * onde o sinal costuma ser ruim.
 *
 * Em troca, o rascunho e o mais curto possivel e some cedo:
 *
 *  - guarda so texto e numero. Foto e assinatura vao direto ao servidor e nunca
 *    passam por aqui — nem como base64, nem como nome de arquivo;
 *  - `limpar()` roda assim que a sessao e gravada com sucesso;
 *  - `limparTodos()` roda no logout, varrendo qualquer rascunho pendente de
 *    outras sessoes.
 *
 * O que NAO esta coberto, e vale saber: um XSS na aplicacao le o localStorage.
 * O cookie de sessao e httpOnly justamente para nao ser lido assim, mas o
 * rascunho nao tem como ser. Enquanto ele existir no aparelho, e material
 * exposto a esse risco.
 */

const PREFIXO = "rascunho-sessao:";

export type RascunhoSessao = {
  observacao: string;
  orientacaoCasa: string;
  /** objetivoId -> valor digitado ou tocado */
  valores: Record<string, string>;
  /** objetivoId -> nota */
  notas: Record<string, string>;
};

export const RASCUNHO_VAZIO: RascunhoSessao = {
  observacao: "",
  orientacaoCasa: "",
  valores: {},
  notas: {},
};

function chave(sessaoId: string): string {
  return `${PREFIXO}${sessaoId}`;
}

/** localStorage falha em modo privado de alguns navegadores e quando a cota estoura. */
export function carregar(sessaoId: string): RascunhoSessao | null {
  try {
    const bruto = window.localStorage.getItem(chave(sessaoId));
    if (!bruto) return null;

    const lido = JSON.parse(bruto) as Partial<RascunhoSessao>;
    return {
      observacao: typeof lido.observacao === "string" ? lido.observacao : "",
      orientacaoCasa: typeof lido.orientacaoCasa === "string" ? lido.orientacaoCasa : "",
      valores: lido.valores ?? {},
      notas: lido.notas ?? {},
    };
  } catch {
    return null;
  }
}

/** Algo digitado ou tocado que ainda so existe no aparelho. */
export function temConteudo(rascunho: RascunhoSessao | null): boolean {
  if (!rascunho) return false;
  const preenchido = (v: string) => v.trim() !== "";
  return (
    preenchido(rascunho.observacao) ||
    preenchido(rascunho.orientacaoCasa) ||
    Object.values(rascunho.valores).some(preenchido) ||
    Object.values(rascunho.notas).some(preenchido)
  );
}

export function salvar(sessaoId: string, rascunho: RascunhoSessao): void {
  try {
    window.localStorage.setItem(chave(sessaoId), JSON.stringify(rascunho));
  } catch {
    // Perder o rascunho e ruim; travar a tela por causa disso e pior.
  }
}

export function limpar(sessaoId: string): void {
  try {
    window.localStorage.removeItem(chave(sessaoId));
  } catch {
    // ignorado de proposito
  }
}

/**
 * Varre TODOS os rascunhos. Chamado no logout: nao basta limpar a sessao atual,
 * porque pode haver rascunho de um atendimento anterior que nunca foi
 * finalizado.
 */
export function limparTodos(): void {
  try {
    const chaves: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const nome = window.localStorage.key(i);
      if (nome?.startsWith(PREFIXO)) chaves.push(nome);
    }
    for (const nome of chaves) window.localStorage.removeItem(nome);
  } catch {
    // ignorado de proposito
  }
}
