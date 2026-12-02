"use client";

import Link from "next/link";
import { useState } from "react";

import type { Objetivo } from "@/dados/objetivo";

// A criacao usa a acao e o formulario da tela de objetivos, e nao uma copia
// local: o limite de ativos e a validacao da meta valem igual pelos dois caminhos.
import { criarObjetivo } from "../objetivos/acoes";
import { FormularioObjetivo } from "../objetivos/formulario-objetivo";
import { resumoMedida, ROTULO_STATUS } from "../objetivos/lista-objetivos";

export function ObjetivosDaAvaliacao({
  pacienteId,
  objetivos,
}: {
  pacienteId: string;
  objetivos: Objetivo[];
}) {
  const [adicionando, setAdicionando] = useState(false);

  return (
    <section className="flex flex-col gap-3 border-t border-borda pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Objetivos</h2>
        {adicionando ? null : (
          <button
            type="button"
            onClick={() => setAdicionando(true)}
            className="min-h-11 rounded-md bg-marca px-4 font-medium text-marca-contraste transition-colors hover:bg-marca-hover"
          >
            Novo objetivo
          </button>
        )}
      </div>

      {adicionando ? (
        <div className="rounded-xl border border-marca bg-painel p-4">
          <FormularioObjetivo
            acao={criarObjetivo.bind(null, pacienteId)}
            rotuloBotao="Adicionar"
            aoCancelar={() => setAdicionando(false)}
          />
        </div>
      ) : null}

      {objetivos.length === 0 ? (
        <p className="text-sm text-secundario">
          Nenhum objetivo ainda. Os criados aqui ficam vinculados a esta avaliação.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {objetivos.map((objetivo) => {
            const ativo = objetivo.status === "ativo";
            return (
              <li
                key={objetivo.id}
                className={`flex flex-col gap-0.5 rounded-xl border border-borda p-4 ${ativo ? "bg-painel" : ""}`}
              >
                <span className={`font-medium text-balance ${ativo ? "" : "text-secundario"}`}>
                  {objetivo.descricao}
                </span>
                <span className="text-sm text-secundario">
                  {ativo ? resumoMedida(objetivo) : `${ROTULO_STATUS[objetivo.status]} · ${resumoMedida(objetivo)}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <Link
        href={`/app/pacientes/${pacienteId}/objetivos`}
        className="inline-flex min-h-11 items-center self-start text-sm font-medium text-marca hover:underline"
      >
        Gerenciar objetivos
      </Link>
    </section>
  );
}
