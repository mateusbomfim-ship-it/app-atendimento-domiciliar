"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import type { Objetivo } from "@/dados/objetivo";
import * as rascunhoSessao from "@/lib/rascunho-sessao";

import { finalizarSessao, voltarSemAtender, type EstadoSessao } from "./acoes";
import { ControleMedida } from "./controle-medida";

const ESTILO_TEXTO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

export function RegistroDeSessao({
  sessaoId,
  objetivos,
}: {
  sessaoId: string;
  objetivos: Objetivo[];
}) {
  const [rascunho, setRascunho] = useState(rascunhoSessao.RASCUNHO_VAZIO);
  const [notasAbertas, setNotasAbertas] = useState<Record<string, boolean>>({});
  const [estado, finalizar, finalizando] = useActionState<EstadoSessao, FormData>(
    finalizarSessao.bind(null, sessaoId),
    {},
  );

  // Recupera o rascunho apos a montagem, nao no primeiro render: o servidor nao
  // tem localStorage, e inicializar o estado com o valor salvo faria o HTML do
  // servidor divergir do cliente na hidratacao.
  //
  // O lint desaconselha setState dentro de efeito por causa de renderizacao em
  // cascata. Aqui e uma unica renderizacao extra, na montagem, e e o preco de
  // hidratar estado que so existe no aparelho — nao ha cascata.
  useEffect(() => {
    const salvo = rascunhoSessao.carregar(sessaoId);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (salvo) setRascunho(salvo);
  }, [sessaoId]);

  // Grava a cada mudanca. Sem debounce de proposito: localStorage e sincrono e
  // barato, e o que se quer proteger e justamente o fechamento repentino da aba.
  useEffect(() => {
    if (rascunho === rascunhoSessao.RASCUNHO_VAZIO) return;
    rascunhoSessao.salvar(sessaoId, rascunho);
  }, [sessaoId, rascunho]);

  function definirValor(objetivoId: string, valor: string) {
    setRascunho((atual) => ({ ...atual, valores: { ...atual.valores, [objetivoId]: valor } }));
  }

  function definirNota(objetivoId: string, nota: string) {
    setRascunho((atual) => ({ ...atual, notas: { ...atual.notas, [objetivoId]: nota } }));
  }

  const medidos = objetivos.filter((objetivo) => rascunho.valores[objetivo.id]).length;

  return (
    <form action={finalizar} className="flex flex-col gap-5">
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      {objetivos.length === 0 ? (
        <p className="text-sm text-secundario">
          Este paciente não tem objetivos ativos. A sessão pode ser registrada só com observação.
        </p>
      ) : null}

      {objetivos.map((objetivo) => {
        const notaAberta = notasAbertas[objetivo.id] ?? false;
        const nota = rascunho.notas[objetivo.id] ?? "";

        return (
          <section key={objetivo.id} className="flex flex-col gap-2">
            <h2 className="text-base font-medium">
              {objetivo.descricao}
              {objetivo.metaValor ? (
                <span className="font-normal text-secundario">
                  {" "}
                  · meta {objetivo.metaValor}
                </span>
              ) : null}
            </h2>

            <ControleMedida
              tipoMedida={objetivo.tipoMedida}
              valor={rascunho.valores[objetivo.id] ?? ""}
              aoEscolher={(valor) => definirValor(objetivo.id, valor)}
              rotuloObjetivo={objetivo.descricao}
            />

            {/* O valor vai no POST por campo oculto: os botoes mexem so em estado. */}
            <input type="hidden" name={`valor-${objetivo.id}`} value={rascunho.valores[objetivo.id] ?? ""} />

            {/* Nota recolhida por padrao — na maioria das sessoes ninguem abre. */}
            {notaAberta ? (
              <textarea
                name={`nota-${objetivo.id}`}
                rows={2}
                value={nota}
                onChange={(evento) => definirNota(objetivo.id, evento.target.value)}
                placeholder="Nota deste objetivo"
                className={ESTILO_TEXTO}
              />
            ) : (
              <>
                <input type="hidden" name={`nota-${objetivo.id}`} value={nota} />
                <button
                  type="button"
                  onClick={() => setNotasAbertas((atual) => ({ ...atual, [objetivo.id]: true }))}
                  className="min-h-11 self-start text-sm underline"
                >
                  {nota ? "Ver nota" : "Adicionar nota"}
                </button>
              </>
            )}
          </section>
        );
      })}

      <label className="flex flex-col gap-1">
        <span className="text-base font-medium">Observação da sessão</span>
        <textarea
          name="observacao"
          rows={3}
          value={rascunho.observacao}
          onChange={(evento) =>
            setRascunho((atual) => ({ ...atual, observacao: evento.target.value }))
          }
          className={ESTILO_TEXTO}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-base font-medium">Orientação para casa</span>
        <textarea
          name="orientacaoCasa"
          rows={3}
          value={rascunho.orientacaoCasa}
          onChange={(evento) =>
            setRascunho((atual) => ({ ...atual, orientacaoCasa: evento.target.value }))
          }
          className={ESTILO_TEXTO}
        />
      </label>

      <p className="-mt-2 text-sm text-secundario">
        Para ditar em vez de digitar, toque no microfone do teclado do celular.
      </p>

      <div className="sticky bottom-0 flex flex-col gap-1 border-t border-borda bg-painel py-3">
        <button
          type="submit"
          disabled={finalizando}
          className="min-h-14 w-full rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 text-lg font-semibold text-marca-contraste disabled:opacity-60"
        >
          {finalizando ? "Finalizando..." : "Finalizar sessão"}
        </button>
        {objetivos.length > 0 ? (
          <p className="text-center text-sm text-secundario">
            {medidos} de {objetivos.length} objetivos medidos
          </p>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Apaga o rascunho depois que a sessao foi gravada.
 *
 * Fica num componente proprio, renderizado so na tela da sessao ja finalizada:
 * chegar aqui e a prova de que o servidor confirmou a escrita. Limpar dentro da
 * acao seria mais cedo — e um erro de rede deixaria o terapeuta sem o dado e
 * sem o rascunho.
 */
export function LimparRascunho({ sessaoId }: { sessaoId: string }) {
  useEffect(() => {
    rascunhoSessao.limpar(sessaoId);
  }, [sessaoId]);

  return null;
}

/**
 * "Voltar" da sessao aberta. Com algo anotado no aparelho, so volta: a sessao
 * fica aberta e o rascunho e retomado depois. Sem nada, pede ao servidor para
 * desfazer o check-in, que ainda confere foto e assinatura antes de apagar.
 */
export function VoltarSessao({ sessaoId, pacienteId }: { sessaoId: string; pacienteId: string }) {
  const router = useRouter();

  return (
    <form
      action={voltarSemAtender.bind(null, sessaoId, pacienteId)}
      onSubmit={(evento) => {
        if (rascunhoSessao.temConteudo(rascunhoSessao.carregar(sessaoId))) {
          evento.preventDefault();
          router.push(`/app?paciente=${pacienteId}`);
        }
      }}
    >
      <button type="submit" className="inline-flex min-h-11 items-center text-sm underline">
        Voltar
      </button>
    </form>
  );
}
