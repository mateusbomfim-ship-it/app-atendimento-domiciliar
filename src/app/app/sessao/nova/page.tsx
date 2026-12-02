import type { Metadata } from "next";
import Link from "next/link";

import * as dadosPaciente from "@/dados/paciente";
import { exigirProfissional } from "@/lib/sessao-login";

import { iniciarSessao } from "./acoes";

export const metadata: Metadata = { title: "Nova sessão" };

export default async function PaginaNovaSessao({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string }>;
}) {
  const profissional = await exigirProfissional();
  const parametros = await searchParams;
  const busca = parametros.busca?.slice(0, 100) ?? "";

  // So os ativos: nao se atende quem teve alta ou foi inativado.
  const pacientes = await dadosPaciente.listar(profissional.id, { busca });

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 p-4 md:max-w-2xl md:p-6">
      <h1 className="text-xl font-semibold tracking-tight">Nova sessão</h1>

      {/* Busca no topo, alcancavel com o polegar antes da lista. */}
      <form method="get">
        <input
          name="busca"
          type="search"
          defaultValue={busca}
          placeholder="Buscar paciente"
          autoComplete="off"
          className="min-h-12 w-full rounded-md border border-zinc-300 bg-white px-3 text-base outline-none focus:border-marca dark:border-zinc-700 dark:bg-zinc-900"
        />
      </form>

      {pacientes.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">
          {busca ? "Nenhum paciente encontrado." : "Nenhum paciente ativo."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pacientes.map((paciente) => (
            <li key={paciente.id}>
              {/*
                Um toque = check-in. Nao ha tela de confirmacao entre escolher o
                paciente e comecar a registrar: o check-in e gravado por esta
                acao e a sessao ja abre.
              */}
              <form action={iniciarSessao.bind(null, paciente.id)}>
                <button
                  type="submit"
                  className="min-h-14 w-full rounded-md border border-zinc-300 px-4 text-left text-base font-medium dark:border-zinc-700"
                >
                  {paciente.nome ?? "(anonimizado)"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <Link href="/app" className="inline-flex min-h-11 items-center text-sm underline">
        Voltar
      </Link>
    </main>
  );
}
