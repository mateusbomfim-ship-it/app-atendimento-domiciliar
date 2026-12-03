import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { AnelProgresso } from "@/componentes/anel-progresso";
import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as painel from "@/dados/painel";
import type { SituacaoPaciente } from "@/dados/paciente";
import { agruparPorPaciente, progressoMedio } from "@/lib/evolucao";
import { calcularIdade, diasDesde, haQuanto, semAcento } from "@/lib/formato";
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
  const [todos, medicoes] = await Promise.all([
    painel.resumoPorPaciente(profissional.id, { incluirAnonimizados: true }),
    painel.medicoesPorPaciente(profissional.id),
  ]);
  const porPaciente = agruparPorPaciente(medicoes);
  const termo = semAcento(busca);
  const achados = termo ? todos.filter((p) => p.nome !== null && semAcento(p.nome).includes(termo)) : todos;
  const lista = achados
    .filter((p) => FILTROS[filtro].aceita(p.situacao))
    .sort((a, b) => Number(a.nome === null) - Number(b.nome === null) || (a.nome ?? "").localeCompare(b.nome ?? "", "pt-BR"));

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina
        titulo="Pacientes"
        subtitulo={`${todos.length} ${todos.length === 1 ? "cadastrado" : "cadastrados"}`}
        acao={
          <Link
            href="/app/pacientes/novo"
            className="flex min-h-12 items-center gap-2 rounded-xl bg-painel px-5 font-semibold text-marca transition-colors hover:bg-marca-suave"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Novo paciente
          </Link>
        }
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-4 sm:px-6 md:py-6">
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
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {lista.map((p) => {
              const etiqueta = ETIQUETA[p.situacao];
              const visita = haQuanto(diasDesde(p.ultimaSessao));
              return (
                <li key={p.id}>
                  <Link
                    href={`/app/pacientes/${p.id}`}
                    className="flex h-full flex-col gap-2 rounded-2xl border border-borda bg-painel p-4 transition-colors hover:border-marca focus-visible:outline-2 focus-visible:outline-marca"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <AnelProgresso valor={progressoMedio(porPaciente.get(p.id) ?? [])} />
                      {etiqueta ? (
                        <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs font-medium text-secundario">{etiqueta}</span>
                      ) : null}
                    </span>
                    <span className={`font-semibold leading-snug text-balance ${p.nome ? "" : "text-secundario"}`}>
                      {p.nome ?? "(anonimizado)"}
                    </span>
                    <span className="text-sm text-apagado">
                      {calcularIdade(p.dataNascimento)} anos · {visita === "Sem visita" ? "sem visita" : `última visita ${visita.toLowerCase()}`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
