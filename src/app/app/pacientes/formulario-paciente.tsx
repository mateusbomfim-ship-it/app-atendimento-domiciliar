"use client";

import Link from "next/link";
import { useActionState } from "react";

import type { EstadoFormulario } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

const TEXTO_CONSENTIMENTO =
  "Declaro que o paciente ou seu responsavel legal foi informado e consente com " +
  "o registro e o tratamento de dados pessoais de saude para fins de " +
  "acompanhamento terapeutico, e que pode revogar este consentimento a qualquer " +
  "momento.";

type Props = {
  acao: (estado: EstadoFormulario, formulario: FormData) => Promise<EstadoFormulario>;
  valoresIniciais?: { nome: string; dataNascimento: string; endereco: string };
  pedirConsentimento: boolean;
  rotuloBotao: string;
  urlCancelar: string;
};

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

export function FormularioPaciente({
  acao,
  valoresIniciais,
  pedirConsentimento,
  rotuloBotao,
  urlCancelar,
}: Props) {
  const [estado, enviar, pendente] = useActionState<EstadoFormulario, FormData>(acao, {});
  const valores = estado.valores ?? valoresIniciais;

  return (
    <form action={enviar} className="flex flex-col gap-4" noValidate>
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Nome</span>
        <input name="nome" type="text" defaultValue={valores?.nome} className={ESTILO_CAMPO} />
        <Erro mensagem={estado.errosPorCampo?.nome} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Data de nascimento</span>
        <input
          name="dataNascimento"
          type="date"
          defaultValue={valores?.dataNascimento}
          className={ESTILO_CAMPO}
        />
        <Erro mensagem={estado.errosPorCampo?.dataNascimento} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Endereco</span>
        <textarea
          name="endereco"
          rows={3}
          defaultValue={valores?.endereco}
          className={ESTILO_CAMPO}
        />
        <Erro mensagem={estado.errosPorCampo?.endereco} />
      </label>

      {pedirConsentimento ? (
        <div className="flex flex-col gap-1 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
          <label className="flex items-start gap-3">
            <input name="consentimento" type="checkbox" className="mt-1 size-4 shrink-0" />
            <span className="text-sm">{TEXTO_CONSENTIMENTO}</span>
          </label>
          <Erro mensagem={estado.errosPorCampo?.consentimento} />
        </div>
      ) : null}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pendente}
          className="flex-1 rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pendente ? "Salvando..." : rotuloBotao}
        </button>
        <Link
          href={urlCancelar}
          className="rounded-md border border-zinc-300 px-4 py-2.5 font-medium dark:border-zinc-700"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
