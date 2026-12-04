"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";

import type { AssinaturaSessao } from "@/dados/assinatura-sessao";
import type { Responsavel } from "@/dados/responsavel";

import { salvarAssinatura, type EstadoUpload } from "./acoes";

/**
 * Canvas de assinatura a dedo.
 *
 * Ponteiro unificado (`pointer*`) cobre dedo, caneta e mouse com um conjunto so
 * de eventos. `touch-none` no CSS e essencial: sem ele o navegador interpreta o
 * arrasto como rolagem da pagina e o traco nunca sai.
 *
 * O canvas fica dentro deste componente, e nao num filho, porque dimensiona-lo
 * exige escrever em `canvas.width` — e ref recebida por prop nao pode ser
 * modificada.
 */
export function Assinatura({
  sessaoId,
  responsaveis,
  assinaturas,
  somenteLeitura,
}: {
  sessaoId: string;
  responsaveis: Responsavel[];
  assinaturas: AssinaturaSessao[];
  somenteLeitura: boolean;
}) {
  const refCanvas = useRef<HTMLCanvasElement | null>(null);
  const desenhando = useRef(false);
  const [aberto, setAberto] = useState(false);
  const [temTraco, setTemTraco] = useState(false);
  const [estado, salvar, salvando] = useActionState<EstadoUpload, FormData>(
    salvarAssinatura.bind(null, sessaoId),
    {},
  );

  // Salvou: fecha o quadro. Aberto, com o traco ainda la e o botao ativo, um
  // segundo toque gravava a mesma assinatura duas vezes. Ajuste durante o
  // render (padrao do React para reagir a uma prop/estado novo), nao efeito.
  const [ultimaConfirmada, setUltimaConfirmada] = useState(estado.enviadaEm);
  if (estado.enviadaEm !== ultimaConfirmada) {
    setUltimaConfirmada(estado.enviadaEm);
    setAberto(false);
    setTemTraco(false);
  }

  // Trava do primeiro toque ate a resposta do servidor. E ref, nao estado: um
  // segundo toque no mesmo quadro de animacao ainda veria o estado antigo.
  const ocupado = useRef(false);
  useEffect(() => {
    ocupado.current = false;
  }, [estado]);

  /**
   * Callback ref em vez de useEffect: roda no instante em que o canvas entra no
   * DOM, que e exatamente quando da para medi-lo.
   *
   * O dimensionamento em pixels reais do aparelho evita traco borrado em tela de
   * alta densidade — sem isso a assinatura sai serrilhada no celular.
   */
  const montarCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    refCanvas.current = canvas;
    if (!canvas) return;

    const densidade = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * densidade;
    canvas.height = canvas.clientHeight * densidade;

    const contexto = canvas.getContext("2d");
    if (!contexto) return;
    contexto.scale(densidade, densidade);
    contexto.lineWidth = 2.5;
    contexto.lineCap = "round";
    contexto.lineJoin = "round";
    // Tinta sempre escura, como no PDF: por isso o quadro e a miniatura tem fundo branco tambem no tema escuro.
    contexto.strokeStyle = "#18181b";
  }, []);

  function posicao(evento: React.PointerEvent<HTMLCanvasElement>) {
    const retangulo = evento.currentTarget.getBoundingClientRect();
    return { x: evento.clientX - retangulo.left, y: evento.clientY - retangulo.top };
  }

  function limpar() {
    const canvas = refCanvas.current;
    const contexto = canvas?.getContext("2d");
    if (!canvas || !contexto) return;
    contexto.clearRect(0, 0, canvas.width, canvas.height);
    setTemTraco(false);
  }

  /**
   * Converte o canvas em PNG e envia. O blob vira File porque a Server Action
   * so reconhece File dentro do FormData.
   */
  async function enviar(formulario: FormData) {
    const canvas = refCanvas.current;
    if (!canvas || ocupado.current) return;
    ocupado.current = true;

    const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, "image/png"));
    if (!blob) {
      ocupado.current = false;
      return;
    }

    formulario.set("assinatura", new File([blob], "assinatura.png", { type: "image/png" }));
    // Depois do await ja nao se esta na transicao do <form action>: sem
    // startTransition, `salvando` nao fica true e o botao seguia ativo durante
    // todo o envio.
    startTransition(() => salvar(formulario));
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-medium">Assinatura do responsável</h2>

      {assinaturas.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {assinaturas.map((assinatura) => (
            <li
              key={assinatura.id}
              className="flex items-center gap-3 rounded-md border border-borda bg-painel p-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/app/arquivo/${assinatura.caminhoArquivo}`}
                alt={`Assinatura de ${assinatura.responsavelNome ?? "responsavel"}`}
                className="h-16 w-32 shrink-0 rounded bg-white object-contain"
              />
              <span className="text-sm">{assinatura.responsavelNome ?? "(anonimizado)"}</span>
            </li>
          ))}
        </ul>
      ) : somenteLeitura ? (
        <p className="text-sm text-secundario">Nenhuma assinatura coletada nesta sessão.</p>
      ) : null}

      {somenteLeitura ? null : responsaveis.length === 0 ? (
        <p className="text-sm text-secundario">
          Cadastre um responsável no paciente para coletar assinatura.
        </p>
      ) : !aberto ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="min-h-14 w-full rounded-md border border-borda px-4 text-base font-medium"
        >
          Coletar assinatura
        </button>
      ) : (
        <form action={enviar} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm">Quem esta assinando</span>
            <select
              name="responsavelId"
              defaultValue={responsaveis[0]?.id}
              className="min-h-12 rounded-md border border-campo bg-painel px-3 text-base"
            >
              {responsaveis.map((responsavel) => (
                <option key={responsavel.id} value={responsavel.id}>
                  {responsavel.nome ?? "(anonimizado)"} — {responsavel.parentesco}
                </option>
              ))}
            </select>
          </label>

          <canvas
            ref={montarCanvas}
            className="h-40 w-full touch-none rounded-md border border-borda bg-white"
            onPointerDown={(evento) => {
              evento.currentTarget.setPointerCapture(evento.pointerId);
              const contexto = evento.currentTarget.getContext("2d");
              if (!contexto) return;
              const { x, y } = posicao(evento);
              contexto.beginPath();
              contexto.moveTo(x, y);
              desenhando.current = true;
            }}
            onPointerMove={(evento) => {
              if (!desenhando.current) return;
              const contexto = evento.currentTarget.getContext("2d");
              if (!contexto) return;
              const { x, y } = posicao(evento);
              contexto.lineTo(x, y);
              contexto.stroke();
            }}
            onPointerUp={() => {
              if (!desenhando.current) return;
              desenhando.current = false;
              setTemTraco(true);
            }}
            onPointerCancel={() => {
              desenhando.current = false;
            }}
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={salvando || !temTraco}
              className="min-h-12 flex-1 rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 font-medium text-marca-contraste disabled:opacity-60"
            >
              {salvando ? "Salvando..." : "Salvar assinatura"}
            </button>
            <button
              type="button"
              onClick={limpar}
              className="min-h-12 rounded-md border border-borda px-4 font-medium"
            >
              Limpar
            </button>
          </div>
        </form>
      )}

      {estado.erroGeral ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estado.erroGeral}
        </p>
      ) : null}
    </section>
  );
}
