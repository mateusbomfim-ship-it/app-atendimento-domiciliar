/**
 * Linha de uma serie so (um objetivo ao longo das sessoes), com a meta como
 * referencia tracejada. SVG renderizado no servidor; o tooltip e o <title>
 * nativo de cada ponto.
 */

const L = 320;
const A = 132;
const M = { topo: 12, dir: 40, base: 22, esq: 28 };

export function GraficoLinha({
  pontos,
  min,
  max,
  meta,
  rotulo,
  passo,
}: {
  pontos: { em: Date; valor: number }[];
  min: number;
  max: number;
  meta: number | null;
  rotulo: (v: number) => string;
  passo: number;
}) {
  if (pontos.length === 0) {
    return <p className="text-sm text-zinc-500">Sem medições ainda</p>;
  }

  const t0 = pontos[0].em.getTime();
  const t1 = Math.max(pontos[pontos.length - 1].em.getTime(), t0 + 1);
  const x = (t: number) => M.esq + ((t - t0) / (t1 - t0)) * (L - M.esq - M.dir);
  const y = (v: number) => M.topo + (1 - (v - min) / (max - min)) * (A - M.topo - M.base);

  const linhasGrade: number[] = [];
  for (let v = min; v <= max + 1e-9; v += passo) linhasGrade.push(v);

  const caminho = pontos.map((p, i) => `${i ? "L" : "M"}${x(p.em.getTime()).toFixed(1)},${y(p.valor).toFixed(1)}`).join("");
  const ultimo = pontos[pontos.length - 1];
  const data = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label={`Medições de ${data(pontos[0].em)} a ${data(ultimo.em)}; última ${rotulo(ultimo.valor)}`}>
      {linhasGrade.map((v) => (
        <g key={v}>
          <line x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} className="stroke-zinc-900/8 dark:stroke-white/10" />
          <text x={M.esq - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-zinc-500 text-[9px] tabular-nums">
            {rotulo(v)}
          </text>
        </g>
      ))}

      {meta !== null ? (
        <g>
          <line x1={M.esq} x2={L - M.dir} y1={y(meta)} y2={y(meta)} strokeDasharray="4 3" className="stroke-destaque" strokeWidth="1.5" />
          <text x={M.esq + 2} y={y(meta)} dy="-0.45em" className="fill-zinc-600 text-[9px] dark:fill-zinc-400">
            meta
          </text>
        </g>
      ) : null}

      <path d={caminho} fill="none" className="stroke-marca" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

      {pontos.map((p, i) => (
        <g key={i}>
          <circle cx={x(p.em.getTime())} cy={y(p.valor)} r="3" className="fill-marca stroke-background" strokeWidth="1.5" />
          {/* alvo de hover maior que o ponto */}
          <circle cx={x(p.em.getTime())} cy={y(p.valor)} r="9" fill="transparent">
            <title>{`${data(p.em)}: ${rotulo(p.valor)}`}</title>
          </circle>
        </g>
      ))}

      <text x={x(ultimo.em.getTime()) + 6} y={y(ultimo.valor)} dy="-0.6em" className="fill-foreground text-[10px] font-medium tabular-nums">
        {rotulo(ultimo.valor)}
      </text>

      <text x={M.esq} y={A - 6} className="fill-zinc-500 text-[9px]">{data(pontos[0].em)}</text>
      <text x={L - M.dir} y={A - 6} textAnchor="end" className="fill-zinc-500 text-[9px]">{data(ultimo.em)}</text>
    </svg>
  );
}
