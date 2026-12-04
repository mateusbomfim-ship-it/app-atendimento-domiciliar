/**
 * Barras verticais de uma serie so (ex.: sessoes por semana). SVG no servidor.
 * So a ultima barra (a semana atual) leva a cor da marca; as outras ficam neutras.
 */

const M = { topo: 18, dir: 4, base: 24, esq: 4 };
const VAO = 6;

export function GraficoBarras({
  barras,
  rotulo,
  valorCurto = String,
  largura = 320,
  altura = 130,
}: {
  barras: { chave: string; legenda: string; valor: number }[];
  rotulo: (v: number) => string;
  /** Texto em cima da barra, onde cabe pouco (ex.: 1,5k). */
  valorCurto?: (v: number) => string;

  largura?: number;
  altura?: number;
}) {
  const L = largura;
  const A = altura;
  const max = Math.max(1, ...barras.map((b) => b.valor));
  const larguraBarra = (L - M.esq - M.dir - VAO * (barras.length - 1)) / barras.length;
  const alturaDe = (v: number) => (v / max) * (A - M.topo - M.base);
  const base = A - M.base;

  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label={barras.map((b) => `${b.legenda}: ${rotulo(b.valor)}`).join("; ")}>
      <line x1={M.esq} x2={L - M.dir} y1={base} y2={base} className="stroke-borda" />
      {barras.map((b, i) => {
        const x = M.esq + i * (larguraBarra + VAO);
        const h = b.valor > 0 ? Math.max(alturaDe(b.valor), 4) : 0;
        return (
          <g key={b.chave}>
            {h > 0 ? (
              // topo arredondado em 4px, base reta presa no eixo
              <path
                d={`M${x},${base}V${base - h + 4}q0,-4 4,-4h${larguraBarra - 8}q4,0 4,4V${base}z`}
                className={i === barras.length - 1 ? "fill-marca" : "fill-apagado/30"}
              />
            ) : null}
            <rect x={x} y={M.topo} width={larguraBarra} height={base - M.topo} fill="transparent">
              <title>{`${b.legenda}: ${rotulo(b.valor)}`}</title>
            </rect>
            {b.valor > 0 ? (
              <text x={x + larguraBarra / 2} y={base - h - 5} textAnchor="middle" className="fill-secundario text-[11px] tabular-nums">
                {valorCurto(b.valor)}
              </text>
            ) : null}
          </g>
        );
      })}
      <text x={M.esq} y={A - 6} className="fill-apagado text-[11px]">{barras[0]?.legenda}</text>
      <text x={L - M.dir} y={A - 6} textAnchor="end" className="fill-apagado text-[11px]">{barras.at(-1)?.legenda}</text>
    </svg>
  );
}
