"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";

import {
  concluirAvaliacao,
  salvarRascunho,
  type EstadoAvaliacao,
} from "./acoes";

/** Tempo parado digitando antes de salvar sozinho. */
const ATRASO_AUTOSSAVE_MS = 1500;

// field-sizing-content faz a caixa crescer com o texto; onde nao houver
// suporte, fica com as 3 linhas de `rows`.
const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

const SECOES = [
  { nome: "demanda", rotulo: "Demanda", ajuda: "O que a família procura" },
  { nome: "historico", rotulo: "Histórico", ajuda: "Histórico relevante do paciente" },
  { nome: "observacaoClinica", rotulo: "Observação clínica", ajuda: "O que foi observado" },
  { nome: "hipotese", rotulo: "Hipótese", ajuda: "Hipótese terapêutica" },
] as const;

type Conteudo = {
  realizadaEm: string;
  demanda: string;
  historico: string;
  observacaoClinica: string;
  hipotese: string;
};

/** Avaliacao concluida: so leitura, como texto corrido e nao como campo bloqueado. */
export function LeituraAvaliacao({ conteudo }: { conteudo: Omit<Conteudo, "realizadaEm"> }) {
  return (
    <div className="flex flex-col gap-5">
      {SECOES.map((secao) => (
        <section key={secao.nome} className="flex flex-col gap-1">
          <h2 className="text-sm font-medium text-secundario">{secao.rotulo}</h2>
          {conteudo[secao.nome] ? (
            <p className="whitespace-pre-wrap">{conteudo[secao.nome]}</p>
          ) : (
            <p className="text-apagado">Não preenchido</p>
          )}
        </section>
      ))}
    </div>
  );
}

export function FormularioAvaliacao({
  pacienteId,
  valoresIniciais,
}: {
  pacienteId: string;
  valoresIniciais: Conteudo;
}) {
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
    if (!formulario) return;
    setPendenteDeSalvar(false);
    // Disparado por timer, fora de um <form action>: sem a transicao o React
    // avisa no console e `salvando` nunca fica true.
    startTransition(() => dispararRascunho(new FormData(formulario)));
  }, [dispararRascunho]);

  function agendarSalvamento() {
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
      className="flex flex-col gap-5"
      noValidate
    >
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Data de realização</span>
        <input name="realizadaEm" type="date" defaultValue={valores.realizadaEm} className={ESTILO_CAMPO} />
        {erros.realizadaEm ? (
          <span className="text-sm text-red-700 dark:text-red-300">{erros.realizadaEm}</span>
        ) : null}
      </label>

      <p className="text-sm text-secundario">
        Para ditar em vez de digitar, toque no microfone do teclado do celular.
      </p>

      {SECOES.map((secao) => (
        <label key={secao.nome} className="flex flex-col gap-1">
          <span className="text-sm font-medium">{secao.rotulo}</span>
          <span className="text-sm text-secundario">{secao.ajuda}</span>
          <textarea
            name={secao.nome}
            rows={3}
            defaultValue={valores[secao.nome]}
            className={`${ESTILO_CAMPO} field-sizing-content min-h-24`}
          />
          {erros[secao.nome] ? (
            <span className="text-sm text-red-700 dark:text-red-300">{erros[secao.nome]}</span>
          ) : null}
        </label>
      ))}

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-1 border-t border-borda bg-painel px-4 py-3 md:mx-0 md:rounded-t-xl md:border-x">
        {erroGeral ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {erroGeral}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={concluindo}
          className="min-h-12 w-full rounded-md bg-marca px-4 font-semibold text-marca-contraste transition-colors hover:bg-marca-hover disabled:opacity-60"
        >
          {concluindo ? "Concluindo..." : "Concluir avaliação"}
        </button>
        <IndicadorDeSalvamento
          salvando={salvando}
          pendente={pendenteDeSalvar}
          salvoEm={estadoRascunho.salvoEm}
          falhou={Boolean(estadoRascunho.erroGeral)}
        />
      </div>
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

  let mensagem = "Salva sozinha. Concluir libera os objetivos e dá para reabrir depois.";
  if (salvando) mensagem = "Salvando...";
  else if (falhou) mensagem = "Falha ao salvar. Edite qualquer campo para tentar de novo.";
  else if (pendente) mensagem = "Alterações não salvas";
  else if (horaSalvo) mensagem = `Rascunho salvo às ${horaSalvo}`;

  return (
    <p
      aria-live="polite"
      className={`min-h-5 text-center text-sm ${falhou ? "text-red-700 dark:text-red-300" : "text-secundario"}`}
    >
      {mensagem}
    </p>
  );
}
