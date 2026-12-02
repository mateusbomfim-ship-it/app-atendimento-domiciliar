import Link from "next/link";

import { GraficoBarras } from "@/componentes/grafico-barras";
import { GraficoLinha } from "@/componentes/grafico-linha";
import type { TipoMedida } from "@/dados/objetivo";
import type { MedicaoPainel, ResumoPaciente } from "@/dados/painel";
import { calcularIdade } from "@/lib/formato";

import { BotaoVoltarCard } from "./botao-voltar-card";

const SITUACAO = { ativo: "Ativo", alta: "Alta", inativo: "Inativo" } as const;

const ESCALA: Record<TipoMedida, { min: number; max: number; passo: number; rotulo: (v: number) => string }> = {
  escala_1_5: { min: 1, max: 5, passo: 1, rotulo: (v) => String(v) },
  percentual: { min: 0, max: 100, passo: 25, rotulo: (v) => `${v}%` },
  binario: { min: 0, max: 1, passo: 1, rotulo: (v) => (v >= 1 ? "Sim" : "Não") },
};

/** Quanto da distancia ate a meta a ultima medicao ja cobriu, de 0 a 1. */
export function progressoAteMeta(tipo: TipoMedida, meta: number | null, valor: number): number {
  const { min, max } = ESCALA[tipo];
  const alvo = meta ?? max;
  if (alvo <= min) return valor >= alvo ? 1 : 0;
  return Math.min(1, Math.max(0, (valor - min) / (alvo - min)));
}

function haQuanto(data: Date | null): string {
  if (!data) return "Nenhuma";
  const dias = Math.floor((Date.now() - data.getTime()) / 86_400_000);
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return `Há ${dias} dias`;
}

export type ObjetivoNoCard = {
  id: string;
  descricao: string;
  tipoMedida: TipoMedida;
  status: MedicaoPainel["status"];
  meta: number | null;
  pontos: { em: Date; valor: number }[];
};

export function CardPaciente({
  resumo,
  objetivos,
  semanas,
}: {
  resumo: ResumoPaciente;
  objetivos: ObjetivoNoCard[];
  semanas: { semana: Date; total: number }[];
}) {
  const progressos = objetivos.map((o) => progressoAteMeta(o.tipoMedida, o.meta, o.pontos.at(-1)!.valor));
  const progresso = progressos.length
    ? Math.round((progressos.reduce((a, b) => a + b, 0) / progressos.length) * 100)
    : null;
  const iniciais = resumo.nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("");
  const totalObjetivos = resumo.objetivosAtivos + resumo.objetivosAtingidos;
  const inativo = resumo.situacao !== "ativo";

  return (
    <details className="group rounded-2xl border border-zinc-900/10 bg-white transition-colors open:col-span-full hover:border-marca/40 open:hover:border-zinc-900/10 dark:border-white/10 dark:bg-zinc-900">
      <summary className="flex cursor-pointer list-none flex-col gap-5 rounded-2xl p-5 outline-none transition-colors hover:bg-[#eef5f4] focus-visible:ring-2 focus-visible:ring-marca group-open:rounded-b-none dark:hover:bg-[#16302d] [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${inativo ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-800" : "bg-marca/12 text-marca"}`}
          >
            {iniciais}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{resumo.nome}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {calcularIdade(resumo.dataNascimento)} anos · {SITUACAO[resumo.situacao]}
            </p>
          </div>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <dl className="grid grid-cols-3 gap-3">
          <div>
            <dt className="text-xs text-zinc-500">Sessões 30 dias</dt>
            <dd className="text-2xl font-medium tabular-nums">{resumo.sessoes30Dias}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Última visita</dt>
            <dd className="pt-1.5 text-sm font-medium">{haQuanto(resumo.ultimaSessao)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Metas atingidas</dt>
            <dd className="text-2xl font-medium tabular-nums">
              {resumo.objetivosAtingidos}
              <span className="text-base text-zinc-400">/{totalObjetivos}</span>
            </dd>
          </div>
        </dl>

        {progresso !== null ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Progresso até as metas</span>
              <span className="font-medium tabular-nums">{progresso}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-900/8 dark:bg-white/10">
              <div className="h-full rounded-full bg-marca" style={{ width: `${progresso}%` }} />
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Nenhuma medição registrada</p>
        )}
      </summary>

      <div className="flex flex-col gap-6 border-t border-zinc-900/10 p-5 dark:border-white/10">
        <div className="flex items-center justify-between gap-4">
          <BotaoVoltarCard />
          <Link href={`/app/pacientes/${resumo.id}`} className="text-sm font-medium text-marca underline-offset-4 hover:underline">
            Abrir prontuário
          </Link>
        </div>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {objetivos.map((o) => {
            const escala = ESCALA[o.tipoMedida];
            return (
              <section key={o.id} className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-balance">{o.descricao}</h3>
                <p className="text-xs text-zinc-500">
                  {o.status === "atingido" ? "Meta atingida" : `Meta ${o.meta === null ? "—" : escala.rotulo(o.meta)}`} ·{" "}
                  {o.pontos.length} medições
                </p>
                <GraficoLinha pontos={o.pontos} min={escala.min} max={escala.max} passo={escala.passo} meta={o.meta} rotulo={escala.rotulo} />
              </section>
            );
          })}
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Sessões por semana</h3>
            <p className="text-xs text-zinc-500">Últimas 12 semanas · {resumo.sessoesTotal} no total</p>
            <GraficoBarras
              rotulo={(v) => (v === 1 ? "1 sessão" : `${v} sessões`)}
              barras={semanas.map((s) => ({
                chave: s.semana.toISOString(),
                legenda: s.semana.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", ""),
                valor: s.total,
              }))}
            />
          </section>
        </div>
      </div>
    </details>
  );
}
