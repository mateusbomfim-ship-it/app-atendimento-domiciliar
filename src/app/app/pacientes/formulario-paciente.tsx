"use client";

import Link from "next/link";
import { useActionState } from "react";

import type { EstadoFormulario } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

const TEXTO_CONSENTIMENTO =
  "Declaro que o paciente ou seu responsável legal foi informado e consente com " +
  "o registro e o tratamento de dados pessoais de saúde para fins de " +
  "acompanhamento terapêutico, e que pode revogar este consentimento a qualquer " +
  "momento.";

const TEXTO_IMAGEM =
  "O paciente ou seu responsável autoriza o registro de fotos durante as sessões. " +
  "As fotos ficam só no prontuário, sem localização. A autorização pode ser revogada " +
  "a qualquer momento; as fotos já registradas são mantidas.";

type Props = {
  acao: (estado: EstadoFormulario, formulario: FormData) => Promise<EstadoFormulario>;
  valoresIniciais?: {
    nome: string;
    dataNascimento: string;
    endereco: string;
    valorSessao?: string;
    autorizaImagem?: string;
  };
  pedirConsentimento: boolean;
  /** Data ja formatada da autorizacao vigente, para mostrar ao editar. */
  imagemAutorizadaEm?: string | null;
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
  imagemAutorizadaEm,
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
        <span className="text-sm font-medium">Endereço</span>
        <textarea
          name="endereco"
          rows={3}
          defaultValue={valores?.endereco}
          className={ESTILO_CAMPO}
        />
        <Erro mensagem={estado.errosPorCampo?.endereco} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Valor da sessão</span>
        <div className="flex items-center rounded-md border border-campo bg-painel focus-within:border-marca">
          <span className="pl-3 text-secundario">R$</span>
          <input
            name="valorSessao"
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={valores?.valorSessao}
            className="w-full bg-transparent px-2 py-2.5 text-base outline-none"
          />
        </div>
        <span className="text-sm text-secundario">
          Opcional. Cada sessão guarda o valor vigente no check-in; mudar aqui não altera as anteriores.
        </span>
        <Erro mensagem={estado.errosPorCampo?.valorSessao} />
      </label>

      {pedirConsentimento ? (
        <fieldset className="flex flex-col gap-1 rounded-md border border-borda p-3">
          <legend className="px-1 text-sm font-medium">Dados de saúde</legend>
          <label className="flex items-start gap-3">
            <input name="consentimento" type="checkbox" className="mt-1 size-4 shrink-0 accent-marca" />
            <span className="text-sm">{TEXTO_CONSENTIMENTO}</span>
          </label>
          <Erro mensagem={estado.errosPorCampo?.consentimento} />
        </fieldset>
      ) : null}

      <fieldset className="flex flex-col gap-2 rounded-md border border-borda p-3">
        <legend className="px-1 text-sm font-medium">Uso de imagem</legend>
        <label className="flex items-start gap-3">
          <input
            name="autorizaImagem"
            type="checkbox"
            // A chave remonta o campo quando a acao devolve valores: defaultChecked
            // so vale na montagem.
            key={valores?.autorizaImagem ?? ""}
            defaultChecked={valores?.autorizaImagem === "on"}
            className="mt-1 size-4 shrink-0 accent-marca"
          />
          <span className="text-sm">{TEXTO_IMAGEM}</span>
        </label>
        {imagemAutorizadaEm ? (
          <p className="text-sm text-secundario tabular-nums">Autorizado em {imagemAutorizadaEm}</p>
        ) : null}
      </fieldset>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pendente}
          className="flex-1 rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
        >
          {pendente ? "Salvando..." : rotuloBotao}
        </button>
        <Link
          href={urlCancelar}
          className="rounded-md border border-borda px-4 py-2.5 font-medium"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
