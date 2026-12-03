"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { ESTILO_VOLTAR, SetaVoltar } from "@/componentes/faixa-pagina";
import type { Objetivo } from "@/dados/objetivo";
import { ESCALA } from "@/lib/evolucao";
import * as rascunhoSessao from "@/lib/rascunho-sessao";

import { finalizarSessao, voltarSemAtender, type EstadoSessao } from "./acoes";
import { ControleMedida } from "./controle-medida";

const ESTILO_TEXTO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

/**
 * Registro da sessao aberta. A ordem da tela segue o atendimento: objetivos,
 * textos, depois fotos e assinatura (`children`), e so entao "Finalizar".
 *
 * Fotos e assinatura tem formularios proprios e HTML nao aninha <form>; por
 * isso elas ficam FORA do formulario de finalizar, e o botao se liga a ele
 * pelo atributo `form`. O que vai no POST continua so objetivos e textos.
 */
export function RegistroDeSessao({
  sessaoId,
  objetivos,
  ultimas,
  children,
}: {
  sessaoId: string;
  objetivos: Objetivo[];
  /** objetivoId -> "60% em 27/11", a medicao anterior para dar contexto. */
  ultimas: Record<string, string>;
  children: React.ReactNode;
}) {
  const idFormulario = `finalizar-${sessaoId}`;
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
    <>
      <form id={idFormulario} action={finalizar} className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Objetivos</h2>
          {objetivos.length === 0 ? (
            <p className="text-sm text-secundario">
              Este paciente não tem objetivos ativos. A sessão pode ser registrada só com observação.
            </p>
          ) : null}

          {objetivos.map((objetivo) => {
            const notaAberta = notasAbertas[objetivo.id] ?? false;
            const nota = rascunho.notas[objetivo.id] ?? "";
            const escala = ESCALA[objetivo.tipoMedida];
            // Em sim/nao a meta e sempre "Sim": nao diz nada.
            const meta =
              objetivo.metaValor !== null && objetivo.tipoMedida !== "binario"
                ? escala.rotulo(Number(objetivo.metaValor))
                : null;
            const ultima = ultimas[objetivo.id];
            const contexto = [meta ? `Meta ${meta}` : null, ultima ? `Última medição: ${ultima}` : "Primeira medição"]
              .filter(Boolean)
              .join(" · ");

            return (
              <div key={objetivo.id} className="flex flex-col gap-3 rounded-xl border border-borda bg-painel p-4">
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-medium text-balance">{objetivo.descricao}</h3>
                  <p className="text-sm text-secundario">{contexto}</p>
                </div>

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
                    aria-label={`Nota de ${objetivo.descricao}`}
                    className={ESTILO_TEXTO}
                  />
                ) : (
                  <>
                    <input type="hidden" name={`nota-${objetivo.id}`} value={nota} />
                    <button
                      type="button"
                      onClick={() => setNotasAbertas((atual) => ({ ...atual, [objetivo.id]: true }))}
                      className="min-h-11 self-start text-sm font-medium text-marca hover:underline"
                    >
                      {nota ? "Ver nota" : "+ Adicionar nota"}
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-semibold">Anotações</h2>
            <p className="text-sm text-secundario">
              Para ditar em vez de digitar, toque no microfone do teclado do celular.
            </p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Observação da sessão</span>
            <textarea
              name="observacao"
              rows={3}
              value={rascunho.observacao}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, observacao: evento.target.value }))}
              className={ESTILO_TEXTO}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Orientação para casa</span>
            <textarea
              name="orientacaoCasa"
              rows={3}
              value={rascunho.orientacaoCasa}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, orientacaoCasa: evento.target.value }))}
              className={ESTILO_TEXTO}
            />
          </label>
        </section>
      </form>

      {children}

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-1 border-t border-borda bg-painel px-4 py-3 md:mx-0 md:rounded-t-xl md:border-x">
        {estado.erroGeral ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {estado.erroGeral}
          </p>
        ) : null}
        <button
          type="submit"
          form={idFormulario}
          disabled={finalizando}
          className="min-h-14 w-full rounded-md bg-marca px-4 text-lg font-semibold text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
        >
          {finalizando ? "Finalizando..." : "Finalizar sessão"}
        </button>
        {objetivos.length > 0 ? (
          <p className="text-center text-sm text-secundario tabular-nums">
            {medidos} de {objetivos.length} {objetivos.length === 1 ? "objetivo medido" : "objetivos medidos"}
          </p>
        ) : null}
      </div>
    </>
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
      <button type="submit" className={ESTILO_VOLTAR}>
        <SetaVoltar />
        Voltar
      </button>
    </form>
  );
}
