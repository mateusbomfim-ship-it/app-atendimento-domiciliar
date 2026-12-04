"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { ESTILO_VOLTAR, SetaVoltar } from "@/componentes/faixa-pagina";
import * as rascunhoSessao from "@/lib/rascunho-sessao";

import { finalizarSessao, voltarSemAtender, type EstadoSessao } from "./acoes";

const ESTILO_TEXTO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

/**
 * Registro da sessao aberta. A ordem da tela segue o atendimento: textos,
 * depois fotos e assinatura (`children`), e so entao "Finalizar".
 *
 * Fotos e assinatura tem formularios proprios e HTML nao aninha <form>; por
 * isso elas ficam FORA do formulario de finalizar, e o botao se liga a ele
 * pelo atributo `form`. O que vai no POST continua so os textos.
 */
export function RegistroDeSessao({ sessaoId, children }: { sessaoId: string; children: React.ReactNode }) {
  const idFormulario = `finalizar-${sessaoId}`;
  const [rascunho, setRascunho] = useState(rascunhoSessao.RASCUNHO_VAZIO);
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

  return (
    <>
      <form id={idFormulario} action={finalizar} className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-semibold">Anotações</h2>
            <p className="text-sm text-secundario">
              Para ditar em vez de digitar, toque no microfone do teclado do celular.
            </p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Registro de Atendimento</span>
            <textarea
              name="observacao"
              rows={3}
              value={rascunho.observacao}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, observacao: evento.target.value }))}
              className={ESTILO_TEXTO}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Orientações para família</span>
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
