"use client";

import { useActionState } from "react";

import type { Responsavel } from "@/dados/responsavel";
import { linkWhatsapp } from "@/lib/formato";

import { adicionarResponsavel, removerResponsavel, type EstadoFormulario } from "./acoes";

const ESTILO_CONTATO =
  "flex min-h-11 items-center rounded-md border border-borda bg-painel px-3 text-sm font-medium transition-colors hover:border-marca hover:text-marca";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <span className="text-sm text-red-700 dark:text-red-300">{mensagem}</span>;
}

/**
 * Cada linha tem seu proprio useActionState porque cada remocao tem seu proprio
 * erro possivel — responsavel que ja assinou uma sessao nao pode ser removido.
 */
function LinhaResponsavel({
  responsavel,
  pacienteId,
}: {
  responsavel: Responsavel;
  pacienteId: string;
}) {
  const [estado, remover, pendente] = useActionState<EstadoFormulario, FormData>(
    removerResponsavel.bind(null, responsavel.id, pacienteId),
    {},
  );

  const whatsapp = linkWhatsapp(responsavel.telefone);
  const telefoneDiscavel = (responsavel.telefone ?? "").replace(/[^\d+]/g, "");

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-borda bg-painel p-4">
      <div className="flex flex-col">
        <span className="font-medium">
          {responsavel.nome ?? "(anonimizado)"}
          <span className="font-normal text-secundario"> · {responsavel.parentesco}</span>
        </span>
        {responsavel.telefone ? (
          <span className="text-sm text-secundario tabular-nums">{responsavel.telefone}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {telefoneDiscavel ? (
          <a href={`tel:${telefoneDiscavel}`} className={ESTILO_CONTATO}>
            Ligar
          </a>
        ) : null}
        {whatsapp ? (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={ESTILO_CONTATO}>
            WhatsApp
          </a>
        ) : null}
        <form action={remover} className="ml-auto">
          <button
            type="submit"
            disabled={pendente}
            className="inline-flex min-h-11 items-center text-sm text-secundario underline disabled:opacity-60"
          >
            Remover
          </button>
        </form>
      </div>
      <Erro mensagem={estado.erroGeral} />
    </li>
  );
}

export function Responsaveis({
  pacienteId,
  responsaveis,
  podeAdicionar,
}: {
  pacienteId: string;
  responsaveis: Responsavel[];
  /** Falso para paciente anonimizado: o servidor recusaria o contato novo. */
  podeAdicionar: boolean;
}) {
  const [estado, adicionar, pendente] = useActionState<EstadoFormulario, FormData>(
    adicionarResponsavel.bind(null, pacienteId),
    {},
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Responsáveis</h2>

      {responsaveis.length === 0 ? (
        <p className="text-sm text-secundario">Nenhum responsável cadastrado.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {responsaveis.map((responsavel) => (
            <LinhaResponsavel
              key={responsavel.id}
              responsavel={responsavel}
              pacienteId={pacienteId}
            />
          ))}
        </ul>
      )}

      {podeAdicionar ? (
      // Fechado por padrao: e raro e ocupava meia tela. Reabre sozinho se o envio voltou com erro.
      <details
        key={estado.erroGeral || estado.errosPorCampo ? "com-erro" : "normal"}
        open={Boolean(estado.erroGeral || estado.errosPorCampo)}
        className="group"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-marca [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="transition-transform group-open:rotate-45">+</span>
          Adicionar responsável
        </summary>
      <form
        action={adicionar}
        className="mt-2 flex flex-col gap-3 rounded-xl border border-borda bg-painel p-4"
        noValidate
      >

        {estado.erroGeral ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {estado.erroGeral}
          </p>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="text-sm">Nome</span>
          <input name="nome" type="text" defaultValue={estado.valores?.nome} className={ESTILO_CAMPO} />
          <Erro mensagem={estado.errosPorCampo?.nome} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Telefone</span>
          <input
            name="telefone"
            type="tel"
            defaultValue={estado.valores?.telefone}
            className={ESTILO_CAMPO}
          />
          <Erro mensagem={estado.errosPorCampo?.telefone} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm">Parentesco</span>
          <input
            name="parentesco"
            type="text"
            defaultValue={estado.valores?.parentesco}
            className={ESTILO_CAMPO}
          />
          <Erro mensagem={estado.errosPorCampo?.parentesco} />
        </label>

        <button
          type="submit"
          disabled={pendente}
          className="min-h-11 rounded-md border border-borda px-4 font-medium disabled:opacity-60"
        >
          {pendente ? "Adicionando..." : "Adicionar"}
        </button>
      </form>
      </details>
      ) : null}
    </section>
  );
}
