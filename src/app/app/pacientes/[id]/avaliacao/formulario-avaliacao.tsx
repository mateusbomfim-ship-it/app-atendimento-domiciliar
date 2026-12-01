"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";

import {
  concluirAvaliacao,
  salvarRascunho,
  type EstadoAvaliacao,
} from "./acoes";

/** Tempo parado digitando antes de salvar sozinho. */
const ATRASO_AUTOSSAVE_MS = 1500;

const ESTILO_TEXTO_LONGO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 disabled:opacity-70 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

const SECOES = [
  { nome: "demanda", rotulo: "Demanda", ajuda: "O que a familia procura." },
  { nome: "historico", rotulo: "Historico", ajuda: "Historico relevante do paciente." },
  { nome: "observacaoClinica", rotulo: "Observacao clinica", ajuda: "O que foi observado." },
  { nome: "hipotese", rotulo: "Hipotese", ajuda: "Hipotese terapeutica." },
] as const;

type Props = {
  pacienteId: string;
  valoresIniciais: {
    realizadaEm: string;
    demanda: string;
    historico: string;
    observacaoClinica: string;
    hipotese: string;
  };
  somenteLeitura: boolean;
};

export function FormularioAvaliacao({ pacienteId, valoresIniciais, somenteLeitura }: Props) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const refTemporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendenteDeSalvar, setPendenteDeSalvar] = useState(false);

  const [estadoRascunho, dispararRascunho, salvando] = useActionState<EstadoAvaliacao, FormData>(
    salvarRascunho.bind(null, pacienteId),
    {},
  );
  const [estadoConclusao, concluir, concluindo] = useActionState<EstadoAvaliacao, FormData>(
    concluirAvaliacao.bind(null, pacienteId),
    {},
  );

  const salvarAgora = useCallback(() => {
    if (refTemporizador.current) {
      clearTimeout(refTemporizador.current);
      refTemporizador.current = null;
    }
    const formulario = refFormulario.current;
    if (!formulario || somenteLeitura) return;
    setPendenteDeSalvar(false);
    // Disparado por timer, fora de um <form action>: sem a transicao o React
    // avisa no console e `salvando` nunca fica true.
    startTransition(() => dispararRascunho(new FormData(formulario)));
  }, [dispararRascunho, somenteLeitura]);

  function agendarSalvamento() {
    if (somenteLeitura) return;
    setPendenteDeSalvar(true);
    if (refTemporizador.current) clearTimeout(refTemporizador.current);
    refTemporizador.current = setTimeout(salvarAgora, ATRASO_AUTOSSAVE_MS);
  }

  // Sair do campo salva na hora: nao faz sentido esperar o temporizador quando
  // a pessoa ja terminou de escrever ali.
  function aoSairDoCampo() {
    if (pendenteDeSalvar) salvarAgora();
  }

  // Desmontar com temporizador armado deixaria o setTimeout disparando sobre um
  // componente que nao existe mais.
  useEffect(() => {
    return () => {
      if (refTemporizador.current) clearTimeout(refTemporizador.current);
    };
  }, []);

  // O React 19 limpa os campos do <form action> depois de cada envio, mesmo
  // quando a conclusao volta com erro. Sem os valores devolvidos pela acao, o
  // texto voltaria ao do carregamento da pagina e o proximo autossave gravaria
  // esse texto antigo por cima do rascunho.
  const valores = { ...valoresIniciais, ...estadoConclusao.valores };
  const erros = { ...estadoRascunho.errosPorCampo, ...estadoConclusao.errosPorCampo };
  const erroGeral = estadoConclusao.erroGeral ?? estadoRascunho.erroGeral;

  return (
    <form
      ref={refFormulario}
      action={concluir}
      onInput={agendarSalvamento}
      onBlur={aoSairDoCampo}
      className="flex flex-col gap-4"
      noValidate
    >
      {erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Data de realizacao</span>
        <input
          name="realizadaEm"
          type="date"
          defaultValue={valores.realizadaEm}
          disabled={somenteLeitura}
          className={ESTILO_TEXTO_LONGO}
        />
        {erros.realizadaEm ? (
          <span className="text-sm text-red-700 dark:text-red-300">{erros.realizadaEm}</span>
        ) : null}
      </label>

      {SECOES.map((secao) => (
        <label key={secao.nome} className="flex flex-col gap-1">
          <span className="text-sm font-medium">{secao.rotulo}</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{secao.ajuda}</span>
          <textarea
            name={secao.nome}
            rows={6}
            defaultValue={valores[secao.nome]}
            disabled={somenteLeitura}
            className={ESTILO_TEXTO_LONGO}
          />
          {erros[secao.nome] ? (
            <span className="text-sm text-red-700 dark:text-red-300">{erros[secao.nome]}</span>
          ) : null}
        </label>
      ))}

      {somenteLeitura ? null : (
        <div className="flex flex-col gap-2">
          <IndicadorDeSalvamento
            salvando={salvando}
            pendente={pendenteDeSalvar}
            salvoEm={estadoRascunho.salvoEm}
            falhou={Boolean(estadoRascunho.erroGeral)}
          />
          <button
            type="submit"
            disabled={concluindo}
            className="rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {concluindo ? "Concluindo..." : "Concluir avaliacao"}
          </button>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Concluir libera a criacao dos objetivos. Da para reabrir depois.
          </p>
        </div>
      )}
    </form>
  );
}

function IndicadorDeSalvamento({
  salvando,
  pendente,
  salvoEm,
  falhou,
}: {
  salvando: boolean;
  pendente: boolean;
  salvoEm?: string;
  falhou: boolean;
}) {
  // Formatar direto no render nao arrisca hidratacao: `salvoEm` so aparece
  // depois de um autossave, que e sempre no cliente. No render do servidor ele e
  // undefined, entao nao ha texto a divergir.
  const horaSalvo = salvoEm
    ? new Date(salvoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;

  let mensagem = "";
  if (salvando) mensagem = "salvando...";
  else if (falhou) mensagem = "falha ao salvar — edite qualquer campo para tentar de novo";
  else if (pendente) mensagem = "alteracoes nao salvas";
  else if (horaSalvo) mensagem = `rascunho salvo as ${horaSalvo}`;

  return (
    <p
      aria-live="polite"
      className={`min-h-5 text-sm ${falhou ? "text-red-700 dark:text-red-300" : "text-zinc-600 dark:text-zinc-400"}`}
    >
      {mensagem}
    </p>
  );
}
