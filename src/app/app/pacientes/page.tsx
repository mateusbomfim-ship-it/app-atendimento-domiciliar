import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { Iniciais } from "@/componentes/iniciais";
import * as painel from "@/dados/painel";
import type { SituacaoPaciente } from "@/dados/paciente";
import { calcularIdade, diasDesde, haQuanto } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";

export const metadata: Metadata = { title: "Pacientes" };

const FILTROS = {
  ativos: { rotulo: "Ativos", vazio: "Nenhum paciente ativo.", aceita: (s: SituacaoPaciente) => s === "ativo" },
  alta: { rotulo: "Alta", vazio: "Nenhum paciente com alta.", aceita: (s: SituacaoPaciente) => s === "alta" },
  inativos: { rotulo: "Inativos", vazio: "Nenhum paciente inativo.", aceita: (s: SituacaoPaciente) => s === "inativo" },
  todos: { rotulo: "Todos", vazio: "Nenhum paciente cadastrado ainda.", aceita: () => true },
} as const;
type Filtro = keyof typeof FILTROS;

const esquemaParametros = z.object({
  busca: z.string().trim().max(100).catch(""),
  filtro: z.enum(Object.keys(FILTROS) as [Filtro, ...Filtro[]]).catch("ativos"),
});

const ETIQUETA: Partial<Record<SituacaoPaciente, string>> = { alta: "Alta", inativo: "Inativo", anonimizado: "Anonimizado" };

/** Busca sem diferenciar acento nem caixa: "jose" acha "José". */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function endereco(filtro: Filtro, busca: string): string {
  const params = new URLSearchParams({
    ...(busca ? { busca } : {}),
    ...(filtro === "ativos" ? {} : { filtro }),
  });
  return params.size ? `/app/pacientes?${params}` : "/app/pacientes";
}

export default async function PaginaPacientes({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string | string[]; filtro?: string | string[] }>;
}) {
  const profissional = await exigirProfissional();
  const { busca, filtro } = esquemaParametros.parse(await searchParams);

  // shortcut: busca e filtro em memoria sobre todos os pacientes do profissional;
  // voltar para WHERE no SQL quando alguem passar de algumas centenas.
  const todos = await painel.resumoPorPaciente(profissional.id, { incluirAnonimizados: true });
  const termo = semAcento(busca);
  const achados = termo ? todos.filter((p) => p.nome !== null && semAcento(p.nome).includes(termo)) : todos;
  const lista = achados
    .filter((p) => FILTROS[filtro].aceita(p.situacao))
    .sort((a, b) => Number(a.nome === null) - Number(b.nome === null) || (a.nome ?? "").localeCompare(b.nome ?? "", "pt-BR"));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4 md:max-w-2xl md:p-6 lg:max-w-4xl">
      <header className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight">Pacientes</h1>
          <p className="text-sm text-secundario tabular-nums">
            {todos.length} {todos.length === 1 ? "cadastrado" : "cadastrados"}
          </p>
        </div>
        <Link
          href="/app/pacientes/novo"
          className="flex min-h-11 items-center rounded-md bg-marca px-4 text-sm font-semibold text-marca-contraste transition-colors hover:bg-marca-hover"
        >
          Novo paciente
        </Link>
      </header>

      <div className="flex flex-col gap-3">
        {/* GET simples: busca e filtro ficam na URL e funcionam sem JS. Enter envia. */}
        <form method="get" role="search">
          {filtro === "ativos" ? null : <input type="hidden" name="filtro" value={filtro} />}
          <input
            name="busca"
            type="search"
            defaultValue={busca}
            placeholder="Buscar por nome"
            aria-label="Buscar paciente por nome"
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-campo bg-painel px-3 text-base outline-none focus:border-marca"
          />
        </form>

        <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-1.5 sm:gap-2">
          {(Object.keys(FILTROS) as Filtro[]).map((chave) => {
            const quantos = achados.filter((p) => FILTROS[chave].aceita(p.situacao)).length;
            const atual = chave === filtro;
            return (
              <Link
                key={chave}
                href={endereco(chave, busca)}
                aria-current={atual ? "page" : undefined}
                className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm sm:px-4 font-medium transition-colors ${
                  atual
                    ? "border-marca bg-marca-suave text-marca"
                    : "border-borda bg-painel text-secundario hover:border-marca hover:text-marca"
                }`}
              >
                {FILTROS[chave].rotulo}
                <span className="tabular-nums text-apagado">{quantos}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {lista.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-borda bg-painel px-4 py-10 text-center">
          <p className="text-secundario">{busca ? `Nenhum paciente encontrado para “${busca}”.` : FILTROS[filtro].vazio}</p>
          {busca ? (
            <Link href={endereco(filtro, "")} className="min-h-11 content-center text-sm font-medium text-marca hover:underline">
              Limpar a busca
            </Link>
          ) : todos.length === 0 ? (
            <Link href="/app/pacientes/novo" className="min-h-11 content-center text-sm font-medium text-marca hover:underline">
              Cadastrar o primeiro
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-borda bg-painel">
          {/* Cabecalho de colunas so no desktop; no celular cada linha resume tudo embaixo do nome. */}
          <div className="hidden grid-cols-[minmax(0,1fr)_64px_128px_88px_16px] gap-4 border-b border-borda px-4 py-2 text-xs font-medium text-apagado md:grid">
            <span>Paciente</span>
            <span>Idade</span>
            <span>Última visita</span>
            <span className="text-right">Sessões 30 dias</span>
            <span />
          </div>
          <ul className="divide-y divide-borda">
            {lista.map((p) => {
              const etiqueta = ETIQUETA[p.situacao];
              const idade = calcularIdade(p.dataNascimento);
              const visita = haQuanto(diasDesde(p.ultimaSessao));
              return (
                <li key={p.id}>
                  <Link
                    href={`/app/pacientes/${p.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-foreground/4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca md:grid md:grid-cols-[minmax(0,1fr)_64px_128px_88px_16px] md:gap-4"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <Iniciais nome={p.nome} apagado={p.situacao !== "ativo"} />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={`truncate font-medium ${p.nome ? "" : "text-secundario"}`}>
                            {p.nome ?? "(anonimizado)"}
                          </span>
                          {etiqueta ? (
                            <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs font-medium text-secundario">
                              {etiqueta}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-sm text-secundario md:hidden">
                          {idade} anos · {visita === "Sem visita" ? "sem visita" : `última visita ${visita.toLowerCase()}`}
                        </span>
                      </span>
                    </span>
                    <span className="hidden text-sm tabular-nums md:block">{idade} anos</span>
                    <span className="hidden text-sm md:block">{visita}</span>
                    <span className="hidden text-right text-sm tabular-nums md:block">{p.sessoes30Dias}</span>
                    <span aria-hidden="true" className="ml-auto text-lg leading-none text-apagado md:ml-0">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </main>
  );
}
