import type { Metadata } from "next";
import Link from "next/link";

import { GraficoObjetivo } from "@/componentes/grafico-objetivo";
import { TrilhaVisitas } from "@/componentes/trilha-visitas";
import * as painel from "@/dados/painel";
import { agruparPorPaciente, progressoMedio, semAvanco, type ObjetivoComMedicoes } from "@/lib/evolucao";
import { calcularIdade } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { iniciarSessao } from "./sessao/nova/acoes";

export const metadata: Metadata = { title: "Início" };

const DIAS_SEM_VISITA_PARA_ALERTA = 7;
const SITUACAO = { ativo: "Ativo", alta: "Alta", inativo: "Inativo" } as const;

type Linha = {
  resumo: painel.ResumoPaciente;
  objetivos: ObjetivoComMedicoes[];
  progresso: number | null;
  semanas: { semana: Date; total: number }[];
  motivos: string[];
};

function diasDesde(data: Date | null): number | null {
  return data ? Math.floor((Date.now() - data.getTime()) / 86_400_000) : null;
}

function haQuanto(dias: number | null): string {
  if (dias === null) return "Sem visita";
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return `Há ${dias} dias`;
}

/** Motivos para o paciente ativo pedir atenção. */
function motivosDeAtencao(resumo: painel.ResumoPaciente, objetivos: ObjetivoComMedicoes[]): string[] {
  if (resumo.situacao !== "ativo") return [];
  const motivos: string[] = [];
  const dias = diasDesde(resumo.ultimaSessao);
  if (dias === null) motivos.push("Nenhuma visita registrada");
  else if (dias > DIAS_SEM_VISITA_PARA_ALERTA) motivos.push(`${dias} dias sem visita`);
  for (const o of objetivos) {
    if (o.status === "ativo" && semAvanco(o.pontos.map((p) => p.valor))) {
      motivos.push(`Sem avanço em “${o.descricao}” nas últimas 4 medições`);
    }
  }
  return motivos;
}

function Iniciais({ nome, apagado, grande = false }: { nome: string; apagado: boolean; grande?: boolean }) {
  const iniciais = nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("");
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${grande ? "size-12 text-base" : "size-9 text-xs"} ${
        apagado ? "bg-foreground/6 text-apagado" : "bg-marca-suave text-marca"
      }`}
    >
      {iniciais}
    </span>
  );
}

// "padrao" = escolhido pelo sistema, nao pelo toque: so aparece marcado a partir do tablet,
// onde o detalhe dele esta visivel ao lado. No celular a lista fica sem selecao.
const SELECAO = {
  pedida: "bg-marca-suave before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r-full before:bg-marca",
  padrao:
    "hover:bg-foreground/4 md:bg-marca-suave md:hover:bg-marca-suave md:before:absolute md:before:inset-y-2 md:before:left-0 md:before:w-1 md:before:rounded-r-full md:before:bg-marca",
  nenhuma: "hover:bg-foreground/4",
};

function LinhaDaLista({ linha, selecao }: { linha: Linha; selecao: keyof typeof SELECAO }) {
  const { resumo, progresso, semanas, motivos } = linha;
  const inativo = resumo.situacao !== "ativo";
  return (
    <li>
      <Link
        href={`/app?paciente=${resumo.id}`}
        aria-current={selecao === "nenhuma" ? undefined : "true"}
        className={`relative flex items-center gap-3 px-4 py-3 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca ${SELECAO[selecao]}`}
      >
        <Iniciais nome={resumo.nome} apagado={inativo} />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{resumo.nome}</span>
            {motivos.length > 0 ? <span className="size-2 shrink-0 rounded-full bg-destaque" title="Pede atenção" /> : null}
          </span>
          <TrilhaVisitas semanas={semanas} />
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-sm font-semibold tabular-nums">{progresso === null ? "—" : `${progresso}%`}</span>
          <span className="text-xs text-apagado">{haQuanto(diasDesde(resumo.ultimaSessao))}</span>
        </span>
      </Link>
    </li>
  );
}

function GrupoDaLista({
  titulo,
  linhas,
  selecionadoId,
  pedido,
}: {
  titulo: string;
  linhas: Linha[];
  selecionadoId: string | null;
  pedido: boolean;
}) {
  if (linhas.length === 0) return null;
  return (
    <div>
      <h3 className="border-b border-borda px-4 pt-4 pb-2 text-xs font-medium text-apagado">
        {titulo} <span className="tabular-nums">({linhas.length})</span>
      </h3>
      <ul className="divide-y divide-borda">
        {linhas.map((l) => (
          <LinhaDaLista
            key={l.resumo.id}
            linha={l}
            selecao={l.resumo.id !== selecionadoId ? "nenhuma" : pedido ? "pedida" : "padrao"}
          />
        ))}
      </ul>
    </div>
  );
}

function Detalhe({ linha }: { linha: Linha }) {
  const { resumo, objetivos, progresso, semanas, motivos } = linha;
  const inativo = resumo.situacao !== "ativo";
  // O grafico principal e o do objetivo ativo com mais medicoes; os outros vem menores abaixo.
  const ordenados = [...objetivos].sort(
    (a, b) => Number(b.status === "ativo") - Number(a.status === "ativo") || b.pontos.length - a.pontos.length,
  );
  const [principal, ...demais] = ordenados;
  const totalObjetivos = resumo.objetivosAtivos + resumo.objetivosAtingidos;

  return (
    <article className="flex flex-col gap-6 rounded-2xl border border-borda bg-painel p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Iniciais nome={resumo.nome} apagado={inativo} grande />
          <div>
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{resumo.nome}</h2>
            <p className="text-sm text-secundario">
              {calcularIdade(resumo.dataNascimento)} anos · {SITUACAO[resumo.situacao]} · última visita{" "}
              {haQuanto(diasDesde(resumo.ultimaSessao)).toLowerCase()}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/app/pacientes/${resumo.id}?de=painel`}
            className="flex min-h-11 items-center rounded-md border border-borda px-4 text-sm font-medium transition-colors hover:border-marca hover:text-marca"
          >
            Abrir prontuário
          </Link>
          {/* Check-in direto deste paciente; alta e inativo nao recebem sessao. */}
          {inativo ? null : (
            <form action={iniciarSessao.bind(null, resumo.id)}>
              <button
                type="submit"
                className="flex min-h-11 items-center rounded-md bg-marca px-4 text-sm font-semibold text-marca-contraste transition-colors hover:bg-marca-hover"
              >
                Nova sessão
              </button>
            </form>
          )}
        </div>
      </header>

      {motivos.length > 0 ? (
        <div className="flex gap-3 rounded-xl border border-destaque/30 bg-destaque/8 px-4 py-3">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-destaque" aria-hidden="true" />
          <div className="flex flex-col gap-0.5 text-sm">
            <p className="font-medium">Pede atenção</p>
            {motivos.map((m) => (
              <p key={m} className="text-secundario">{m}</p>
            ))}
          </div>
        </div>
      ) : null}

      <dl className="grid grid-cols-3 gap-4 border-y border-borda py-4">
        <div>
          <dt className="text-xs text-apagado">Progresso até as metas</dt>
          <dd className="text-2xl font-semibold tabular-nums text-marca">{progresso === null ? "—" : `${progresso}%`}</dd>
        </div>
        <div>
          <dt className="text-xs text-apagado">Sessões em 30 dias</dt>
          <dd className="text-2xl font-semibold tabular-nums">{resumo.sessoes30Dias}</dd>
        </div>
        <div>
          <dt className="text-xs text-apagado">Metas atingidas</dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {resumo.objetivosAtingidos}
            <span className="text-base font-normal text-apagado">/{totalObjetivos}</span>
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Visitas nas últimas 12 semanas</h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TrilhaVisitas semanas={semanas} grande />
          <span className="text-xs text-apagado">
            {semanas.reduce((s, w) => s + w.total, 0)} sessões · vazia = semana sem visita
          </span>
        </div>
      </div>

      {principal ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-medium text-balance">{principal.descricao}</h3>
          <p className="text-xs text-apagado">
            {principal.status === "atingido" ? "Meta atingida" : "Em andamento"} · {principal.pontos.length} medições
          </p>
          <GraficoObjetivo objetivo={principal} principal />
        </section>
      ) : (
        <p className="text-sm text-apagado">Nenhuma medição registrada ainda.</p>
      )}

      {demais.map((o) => (
        <section key={o.id} className="flex flex-col gap-2 border-t border-borda pt-5">
          <h3 className="text-sm font-medium text-balance">{o.descricao}</h3>
          <p className="text-xs text-apagado">
            {o.status === "atingido" ? "Meta atingida" : "Em andamento"} · {o.pontos.length} medições
          </p>
          <GraficoObjetivo objetivo={o} principal={false} />
        </section>
      ))}
    </article>
  );
}

export default async function PaginaApp({ searchParams }: { searchParams: Promise<{ paciente?: string }> }) {
  const profissional = await exigirProfissional();
  const [resumos, medicoes, semanas, parametros] = await Promise.all([
    painel.resumoPorPaciente(profissional.id),
    painel.medicoesPorPaciente(profissional.id),
    painel.sessoesPorSemana(profissional.id),
    searchParams,
  ]);

  const porPaciente = agruparPorPaciente(medicoes);
  const linhas: Linha[] = resumos.map((r) => {
    const objetivos = porPaciente.get(r.id) ?? [];
    return {
      resumo: r,
      objetivos,
      progresso: progressoMedio(objetivos),
      semanas: semanas.filter((s) => s.pacienteId === r.id),
      motivos: motivosDeAtencao(r, objetivos),
    };
  });
  const atencao = linhas.filter((l) => l.motivos.length > 0);
  const emDia = linhas.filter((l) => l.resumo.situacao === "ativo" && l.motivos.length === 0);
  const encerrados = linhas.filter((l) => l.resumo.situacao !== "ativo");

  // ?paciente= vem da URL: valida o formato e so aceita id que esta na lista
  // deste profissional (a lista ja veio filtrada por profissional_id).
  const idPedido = esquemaId.safeParse(parametros.paciente);
  const pedido = idPedido.success ? linhas.find((l) => l.resumo.id === idPedido.data) : undefined;
  // Do tablet para cima sempre ha um paciente em foco; no celular, so quando foi pedido.
  const emFoco = pedido ?? atencao[0] ?? emDia[0] ?? linhas[0];

  const ativos = atencao.length + emDia.length;
  const sessoes30 = resumos.reduce((soma, r) => soma + r.sessoes30Dias, 0);
  const atingidas = resumos.reduce((soma, r) => soma + r.objetivosAtingidos, 0);
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
      <div className={`flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${pedido ? "hidden md:flex" : "flex"}`}>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-apagado first-letter:uppercase">{hoje}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Seus pacientes</h1>
          <p className="text-sm text-secundario tabular-nums">
            {ativos} ativos · {sessoes30} sessões nos últimos 30 dias · {atingidas} metas atingidas
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/app/pacientes/novo"
            className="flex min-h-12 items-center justify-center rounded-md border border-borda bg-painel px-4 font-medium transition-colors hover:border-marca hover:text-marca"
          >
            Novo paciente
          </Link>
          {/* Primeiro toque do fluxo de 90 segundos: o alvo mais forte da tela. */}
          <Link
            href="/app/sessao/nova"
            className="flex min-h-12 flex-1 items-center justify-center rounded-md bg-marca px-5 font-semibold text-marca-contraste transition-colors hover:bg-marca-hover sm:flex-none"
          >
            Nova sessão
          </Link>
        </div>
      </div>

      {linhas.length === 0 ? (
        <p className="text-secundario">
          Nenhum paciente ainda.{" "}
          <Link href="/app/pacientes/novo" className="font-medium text-marca underline">
            Cadastrar o primeiro
          </Link>
        </p>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[360px_minmax(0,1fr)]">
          <nav
            aria-label="Pacientes"
            className={`overflow-hidden rounded-2xl border border-borda bg-painel md:sticky md:top-6 ${pedido ? "hidden md:block" : ""}`}
          >
            {(
              [
                ["Pedem atenção", atencao],
                ["Em dia", emDia],
                ["Alta e inativos", encerrados],
              ] as const
            ).map(([titulo, grupo]) => (
              <GrupoDaLista key={titulo} titulo={titulo} linhas={grupo} selecionadoId={emFoco?.resumo.id ?? null} pedido={Boolean(pedido)} />
            ))}
          </nav>

          {emFoco ? (
            <div className={`flex flex-col gap-4 ${pedido ? "" : "hidden md:flex"}`}>
              <Link href="/app" className="flex min-h-11 items-center gap-1 self-start text-sm font-medium text-secundario hover:text-foreground md:hidden">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Todos os pacientes
              </Link>
              <Detalhe linha={emFoco} />
            </div>
          ) : null}
        </div>
      )}
    </main>
  );
}
