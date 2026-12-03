import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import { Iniciais } from "@/componentes/iniciais";
import * as painel from "@/dados/painel";
import * as dadosSessao from "@/dados/sessao";
import { diasDesde, haQuanto, semAcento } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";

import { iniciarSessao } from "./acoes";

export const metadata: Metadata = { title: "Nova sessão" };

const esquemaBusca = z.string().trim().max(100).catch("");

function horario(data: Date): string {
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export default async function PaginaNovaSessao({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string | string[] }>;
}) {
  const profissional = await exigirProfissional();
  const busca = esquemaBusca.parse((await searchParams).busca);

  const [resumos, abertas] = await Promise.all([
    painel.resumoPorPaciente(profissional.id),
    dadosSessao.listarAbertas(profissional.id),
  ]);

  // So os ativos: nao se atende quem teve alta ou foi inativado.
  // Quem ja tem sessao aberta aparece em "Em andamento", nao de novo na lista.
  const comAberta = new Set(abertas.map((s) => s.pacienteId));
  const termo = semAcento(busca);
  const pacientes = resumos
    .filter((p) => p.situacao === "ativo" && !comAberta.has(p.id))
    .filter((p) => !termo || semAcento(p.nome).includes(termo))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const abertasVisiveis = abertas.filter((s) => !termo || semAcento(s.pacienteNome ?? "").includes(termo));

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina estreita voltar="/app" titulo="Nova sessão" subtitulo="Toque no paciente para registrar a entrada" />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4 md:max-w-2xl md:p-6">
        {/* Busca no topo, alcancavel com o polegar antes da lista. Enter envia. */}
        <form method="get" role="search">
          <input
            name="busca"
            type="search"
            defaultValue={busca}
            placeholder="Buscar paciente"
            aria-label="Buscar paciente por nome"
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-campo bg-painel px-3 text-base outline-none focus:border-marca"
          />
        </form>

        {abertasVisiveis.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-secundario">Em andamento</h2>
            <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-marca/50 bg-painel">
              {abertasVisiveis.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/app/sessao/${s.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-marca-suave"
                  >
                    <Iniciais nome={s.pacienteNome} apagado={false} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">{s.pacienteNome ?? "(anonimizado)"}</span>
                      <span className="text-sm text-secundario tabular-nums">Começou às {horario(s.checkinEm)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-marca">Continuar</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-2">
          {abertasVisiveis.length > 0 ? <h2 className="text-sm font-medium text-secundario">Pacientes ativos</h2> : null}
          {pacientes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-borda bg-painel px-4 py-10 text-center">
              <p className="text-secundario">
                {busca ? `Nenhum paciente ativo encontrado para “${busca}”.` : "Nenhum paciente ativo."}
              </p>
              {busca ? (
                <Link href="/app/sessao/nova" className="min-h-11 content-center text-sm font-medium text-marca hover:underline">
                  Limpar a busca
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
              {pacientes.map((p) => (
                <li key={p.id}>
                  {/*
                    Um toque = check-in. Nao ha tela de confirmacao entre escolher o
                    paciente e comecar a registrar: o check-in e gravado por esta
                    acao e a sessao ja abre. "Voltar" na sessao vazia desfaz.
                  */}
                  <form action={iniciarSessao.bind(null, p.id)}>
                    <button
                      type="submit"
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-foreground/4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca"
                    >
                      <Iniciais nome={p.nome} apagado={false} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium">{p.nome}</span>
                        <span className="text-sm text-secundario">
                          {p.ultimaSessao ? `Última visita ${haQuanto(diasDesde(p.ultimaSessao)).toLowerCase()}` : "Sem visita ainda"}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-lg leading-none text-apagado">
                        ›
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
