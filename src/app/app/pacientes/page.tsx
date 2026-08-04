import type { Metadata } from "next";
import Link from "next/link";

import * as dadosPaciente from "@/dados/paciente";
import { calcularIdade, formatarData } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";

export const metadata: Metadata = { title: "Pacientes" };

export default async function PaginaPacientes({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string; inativos?: string }>;
}) {
  const profissional = await exigirProfissional();
  const parametros = await searchParams;

  const busca = parametros.busca?.slice(0, 100) ?? "";
  const incluirInativos = parametros.inativos === "1";

  const pacientes = await dadosPaciente.listar(profissional.id, { busca, incluirInativos });

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Pacientes</h1>
        <Link
          href="/app/pacientes/novo"
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Novo
        </Link>
      </div>

      {/* GET simples: a busca fica na URL, o link e compartilhavel e funciona sem JS. */}
      <form method="get" className="flex gap-2">
        <input
          name="busca"
          type="search"
          defaultValue={busca}
          placeholder="Buscar por nome"
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
        />
        {incluirInativos ? <input type="hidden" name="inativos" value="1" /> : null}
        <button
          type="submit"
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700"
        >
          Buscar
        </button>
      </form>

      <Link
        href={`/app/pacientes?${new URLSearchParams({
          ...(busca ? { busca } : {}),
          ...(incluirInativos ? {} : { inativos: "1" }),
        })}`}
        className="text-sm underline"
      >
        {incluirInativos ? "Mostrar so os ativos" : "Mostrar tambem os inativos"}
      </Link>

      {pacientes.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">
          {busca ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado ainda."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pacientes.map((paciente) => (
            <li key={paciente.id}>
              <Link
                href={`/app/pacientes/${paciente.id}`}
                className="flex flex-col gap-0.5 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <span className="font-medium">{paciente.nome ?? "(anonimizado)"}</span>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">
                  {calcularIdade(paciente.dataNascimento)} anos ·{" "}
                  {formatarData(paciente.dataNascimento)}
                  {paciente.situacao !== "ativo" ? ` · ${paciente.situacao}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
