"use client";

import { useEffect, useState } from "react";

/**
 * Oferece um PDF para a familia: compartilhar (WhatsApp no celular) ou salvar.
 * Usado no relatorio da sessao finalizada e no extrato mensal.
 *
 * O PDF e baixado assim que o cartao aparece, e nao no toque: o iPhone so
 * aceita abrir o compartilhamento logo depois do toque, e esperar a rede no
 * meio faz o pedido ser recusado.
 *
 * Sem compartilhamento de arquivo (computador), "WhatsApp" cai no download e a
 * dica explica como anexar.
 */
export function EnviarPdf({
  url,
  nomeArquivo,
  titulo,
  documento,
}: {
  url: string;
  nomeArquivo: string;
  titulo: string;
  /** Substantivo masculino usado nos botoes e avisos: "relatório", "extrato". */
  documento: string;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [podeCompartilhar, setPodeCompartilhar] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;
    fetch(url)
      .then((resposta) => {
        if (!resposta.ok) throw new Error(`status ${resposta.status}`);
        return resposta.blob();
      })
      .then((blob) => {
        if (cancelado) return;
        const pdf = new File([blob], nomeArquivo, { type: "application/pdf" });
        setArquivo(pdf);
        setPodeCompartilhar(Boolean(navigator.canShare?.({ files: [pdf] })));
      })
      .catch(() => {
        if (!cancelado) setErro(`Não foi possível preparar o ${documento}. Recarregue a página.`);
      });
    return () => {
      cancelado = true;
    };
  }, [url, nomeArquivo, documento]);

  async function compartilhar() {
    if (!arquivo) return;
    if (!podeCompartilhar) {
      baixar(arquivo);
      return;
    }
    try {
      await navigator.share({ files: [arquivo], title: documento.charAt(0).toUpperCase() + documento.slice(1) });
    } catch (falha) {
      // Fechar a lista de apps sem escolher nada nao e erro.
      if ((falha as Error).name !== "AbortError") setErro(`O compartilhamento falhou. Use Salvar o ${documento}.`);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-marca/40 bg-marca-suave p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{titulo}</h2>
        <p className="text-sm text-secundario">
          {podeCompartilhar
            ? "No WhatsApp, escolha o responsável na lista de contatos."
            : `No computador, salve o ${documento} e anexe na conversa do WhatsApp Web.`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={compartilhar}
          disabled={!arquivo}
          className="flex min-h-11 items-center rounded-md bg-marca px-4 text-sm font-semibold text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
        >
          {arquivo ? "Compartilhar pelo WhatsApp" : `Preparando ${documento}...`}
        </button>
        <a
          href={url}
          download={nomeArquivo}
          className="flex min-h-11 items-center rounded-md border border-borda bg-painel px-4 text-sm font-medium transition-colors hover:border-marca hover:text-marca"
        >
          Salvar o {documento}
        </a>
      </div>

      {erro ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {erro}
        </p>
      ) : null}
    </section>
  );
}

function baixar(arquivo: File) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = arquivo.name;
  link.click();
  URL.revokeObjectURL(link.href);
}
