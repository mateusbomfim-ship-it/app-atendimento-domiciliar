import type { Metadata } from "next";
import Link from "next/link";

import * as painel from "@/dados/painel";
import { exigirProfissional } from "@/lib/sessao-login";

import { CardPaciente, type ObjetivoNoCard } from "./card-paciente";

export const metadata: Metadata = { title: "Início" };

export default async function PaginaApp() {
  const profissional = await exigirProfissional();
  const [resumos, medicoes, semanas] = await Promise.all([
    painel.resumoPorPaciente(profissional.id),
    painel.medicoesPorPaciente(profissional.id),
    painel.sessoesPorSemana(profissional.id),
  ]);

  const objetivosPorPaciente = new Map<string, ObjetivoNoCard[]>();
  for (const m of medicoes) {
    const lista = objetivosPorPaciente.get(m.pacienteId) ?? [];
    let objetivo = lista.find((o) => o.id === m.objetivoId);
    if (!objetivo) {
      objetivo = {
        id: m.objetivoId,
        descricao: m.descricao,
        tipoMedida: m.tipoMedida,
        status: m.status,
        meta: m.metaValor === null ? null : Number(m.metaValor),
        pontos: [],
      };
      lista.push(objetivo);
      objetivosPorPaciente.set(m.pacienteId, lista);
    }
    objetivo.pontos.push({ em: m.em, valor: Number(m.valor) });
  }

  const ativos = resumos.filter((r) => r.situacao === "ativo");
  const sessoes30 = resumos.reduce((soma, r) => soma + r.sessoes30Dias, 0);
  const atingidos = resumos.reduce((soma, r) => soma + r.objetivosAtingidos, 0);
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-zinc-500 first-letter:uppercase">{hoje}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Seus pacientes</h1>
        </div>
        <div className="flex gap-3">
          <Link
            href="/app/pacientes/novo"
            className="flex min-h-12 items-center justify-center rounded-md border border-zinc-300 bg-white px-4 font-medium transition-colors hover:border-marca hover:text-marca dark:border-zinc-700 dark:bg-transparent"
          >
            Novo paciente
          </Link>
          {/* Primeiro toque do fluxo de 90 segundos: o alvo mais forte da tela. */}
          <Link
            href="/app/sessao/nova"
            className="flex min-h-12 flex-1 items-center justify-center rounded-md bg-marca px-5 font-semibold text-marca-contraste transition-colors hover:bg-marca/90 sm:flex-none"
          >
            Nova sessão
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          ["Pacientes ativos", ativos.length],
          ["Sessões em 30 dias", sessoes30],
          ["Metas atingidas", atingidos],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-2xl border border-zinc-900/10 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
            <dt className="text-xs text-zinc-500 sm:text-sm">{rotulo}</dt>
            <dd className="text-3xl font-medium tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>

      {resumos.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">
          Nenhum paciente ainda.{" "}
          <Link href="/app/pacientes/novo" className="font-medium text-marca underline">
            Cadastrar o primeiro
          </Link>
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resumos.map((r) => (
            <CardPaciente
              key={r.id}
              resumo={r}
              objetivos={objetivosPorPaciente.get(r.id) ?? []}
              semanas={semanas.filter((s) => s.pacienteId === r.id)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
