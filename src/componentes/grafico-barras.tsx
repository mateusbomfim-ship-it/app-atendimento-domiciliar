/** Barras verticais de uma serie so (ex.: sessoes por semana). SVG no servidor. */

const L = 320;
const A = 120;
const M = { topo: 14, dir: 4, base: 20, esq: 4 };
const VAO = 4;

export function GraficoBarras({
  barras,
  rotulo,
}: {
  barras: { chave: string; legenda: string; valor: number }[];
  rotulo: (v: number) => string;
}) {
  const max = Math.max(1, ...barras.map((b) => b.valor));
  const largura = (L - M.esq - M.dir - VAO * (barras.length - 1)) / barras.length;
  const altura = (v: number) => (v / max) * (A - M.topo - M.base);
  const base = A - M.base;

  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label={barras.map((b) => `${b.legenda}: ${rotulo(b.valor)}`).join("; ")}>
      <line x1={M.esq} x2={L - M.dir} y1={base} y2={base} className="stroke-zinc-900/15 dark:stroke-white/15" />
      {barras.map((b, i) => {
        const x = M.esq + i * (largura + VAO);
        const h = b.valor > 0 ? Math.max(altura(b.valor), 4) : 0;
        return (
          <g key={b.chave}>
            {h > 0 ? (
              // topo arredondado em 4px, base reta presa no eixo
              <path
                d={`M${x},${base}V${base - h + 4}q0,-4 4,-4h${largura - 8}q4,0 4,4V${base}z`}
                className={i === barras.length - 1 ? "fill-marca" : "fill-marca/45"}
              />
            ) : null}
            <rect x={x} y={M.topo} width={largura} height={base - M.topo} fill="transparent">
              <title>{`${b.legenda}: ${rotulo(b.valor)}`}</title>
            </rect>
            {b.valor > 0 ? (
              <text x={x + largura / 2} y={base - h - 4} textAnchor="middle" className="fill-zinc-600 text-[9px] tabular-nums dark:fill-zinc-400">
                {b.valor}
              </text>
            ) : null}
          </g>
        );
      })}
      <text x={M.esq} y={A - 5} className="fill-zinc-500 text-[9px]">{barras[0]?.legenda}</text>
      <text x={L - M.dir} y={A - 5} textAnchor="end" className="fill-zinc-500 text-[9px]">{barras.at(-1)?.legenda}</text>
    </svg>
  );
}
