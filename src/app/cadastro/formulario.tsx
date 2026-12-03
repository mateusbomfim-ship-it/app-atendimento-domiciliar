"use client";

import Link from "next/link";
import { useActionState } from "react";

import { BotaoGoogle } from "@/componentes/botao-google";
import { CampoSenha } from "@/componentes/campo-senha";
import { ESPECIALIDADES } from "@/lib/validacao";

import { cadastrar, cadastrarComGoogle, type EstadoCadastro } from "./acoes";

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

/** Com `google`, e o fim do cadastro pelo Google: sem e-mail nem senha no formulario. */
export function FormularioCadastro({ google }: { google?: { nome: string; email: string } }) {
  const [estado, acao, pendente] = useActionState<EstadoCadastro, FormData>(
    google ? cadastrarComGoogle : cadastrar,
    {},
  );
  const campos = google ? CAMPOS.filter((campo) => campo.nome !== "email") : CAMPOS;
  const valores = estado.valores ?? (google ? { nome: google.nome } : undefined);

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

      {google ? (
        <p className="rounded-md bg-marca-suave px-3 py-2 text-sm">
          Conta Google: <span className="font-medium">{google.email}</span>
        </p>
      ) : null}

      {campos.map((campo) => (
        <label key={campo.nome} className="flex flex-col gap-1">
          <span className="text-sm font-medium">{campo.rotulo}</span>
          <input
            name={campo.nome}
            type={campo.tipo}
            autoComplete={campo.autoComplete}
            defaultValue={valores?.[campo.nome]}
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

      {google ? null : (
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
      )}

      <button
        type="submit"
        disabled={pendente}
        className="rounded-md bg-marca transition-colors hover:bg-marca-hover px-4 py-2.5 font-medium text-marca-contraste disabled:opacity-60"
      >
        {pendente ? "Criando conta..." : "Criar conta"}
      </button>

      {google ? null : <BotaoGoogle rotulo="Criar conta com Google" />}

      <p className="text-sm text-secundario">
        Já tem conta?{" "}
        <Link href="/entrar" className="underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
