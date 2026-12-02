/** Vazia sem visita, meio cheia com uma, cheia com duas ou mais. */
function estiloBolinha(total: number): string {
  return total === 0 ? "border border-apagado/50" : total === 1 ? "border-2 border-marca bg-marca/35" : "bg-marca";
}

/**
 * Uma bolinha por semana (mais antiga a esquerda). Mostra num relance a
 * regularidade do atendimento.
 */
export function TrilhaVisitas({ semanas, grande = false }: { semanas: { semana: Date; total: number }[]; grande?: boolean }) {
  const total = semanas.reduce((s, w) => s + w.total, 0);
  const tamanho = grande ? "size-3" : "size-2";
  return (
    <span className={`flex items-center ${grande ? "gap-1.5" : "gap-1"}`} role="img" aria-label={`${total} sessões nas últimas ${semanas.length} semanas`}>
      {semanas.map((w) => (
        <span
          key={w.semana.toISOString()}
          title={`Semana de ${w.semana.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}: ${w.total} ${w.total === 1 ? "sessão" : "sessões"}`}
          className={`${tamanho} rounded-full ${estiloBolinha(w.total)}`}
        />
      ))}
    </span>
  );
}

/** Legenda dos tres estados da bolinha, desenhados como na trilha. */
export function LegendaTrilha() {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-apagado">
      {(
        [
          [0, "sem visita"],
          [1, "1 visita"],
          [2, "2 ou mais"],
        ] as const
      ).map(([total, rotulo]) => (
        <span key={total} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2.5 rounded-full ${estiloBolinha(total)}`} />
          {rotulo}
        </span>
      ))}
    </span>
  );
}
