"use client";

import Link from "next/link";
import { useActionState } from "react";

import { CampoSenha } from "@/componentes/campo-senha";
import { ESPECIALIDADES } from "@/lib/validacao";

import { cadastrar, type EstadoCadastro } from "./acoes";

const ESTILO_CAMPO =
  "w-full rounded-md border border-campo bg-painel px-3 py-2.5 text-base outline-none focus:border-marca";

const CAMPOS = [
  { nome: "nome", rotulo: "Nome", tipo: "text", autoComplete: "name" },
  {
    nome: "registroConselho",
    rotulo: "Registro do conselho",
    tipo: "text",
    autoComplete: "off",
  },
  { nome: "email", rotulo: "E-mail", tipo: "email", autoComplete: "email" },
] as const;

export function FormularioCadastro() {
  const [estado, acao, pendente] = useActionState<EstadoCadastro, FormData>(
    cadastrar,
    {},
  );

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      {estado.erroGeral ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      {CAMPOS.map((campo) => (
        <label key={campo.nome} className="flex flex-col gap-1">
          <span className="text-sm font-medium">{campo.rotulo}</span>
          <input
            name={campo.nome}
            type={campo.tipo}
            autoComplete={campo.autoComplete}
            defaultValue={estado.valores?.[campo.nome]}
            className={ESTILO_CAMPO}
          />
          {estado.errosPorCampo?.[campo.nome] ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo[campo.nome]}
            </span>
          ) : null}
        </label>
      ))}

      {/* O campo "Qual?" so aparece com "Outro" escolhido, via :has no CSS, sem estado no cliente. */}
      <div className="group flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Especialidade</span>
          {/* key: o select so le defaultValue na montagem; muda ao voltar com erro. */}
          <select
            key={estado.valores?.especialidade}
            name="especialidade"
            defaultValue={estado.valores?.especialidade ?? ""}
            className={`${ESTILO_CAMPO} min-h-11`}
          >
            <option value="" disabled>
              Escolha
            </option>
            {Object.entries(ESPECIALIDADES).map(([codigo, rotulo]) => (
              <option key={codigo} value={codigo}>
                {rotulo}
              </option>
            ))}
          </select>
          {estado.errosPorCampo?.especialidade ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo.especialidade}
            </span>
          ) : null}
        </label>

        <label className="hidden flex-col gap-1 group-has-[option[value=outro]:checked]:flex">
          <span className="text-sm font-medium">Qual especialidade?</span>
          <input
            name="especialidadeOutra"
            type="text"
            autoComplete="off"
            maxLength={100}
            defaultValue={estado.valores?.especialidadeOutra}
            className={ESTILO_CAMPO}
          />
          {estado.errosPorCampo?.especialidadeOutra ? (
            <span className="text-sm text-red-700 dark:text-red-300">
              {estado.errosPorCampo.especialidadeOutra}
            </span>
          ) : null}
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Senha</span>
        <CampoSenha
          name="senha"
          autoComplete="new-password"
          className={ESTILO_CAMPO}
        />
        <span className="text-sm text-secundario">
          Mínimo de 10 caracteres.
        </span>
        {estado.errosPorCampo?.senha ? (
          <span className="text-sm text-red-700 dark:text-red-300">
            {estado.errosPorCampo.senha}
          </span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
      >
        {pendente ? "Criando conta..." : "Criar conta"}
      </button>

      <p className="text-sm text-secundario">
        Já tem conta?{" "}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
