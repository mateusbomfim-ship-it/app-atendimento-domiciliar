/**
 * Linha de uma serie so (um objetivo ao longo das sessoes), com a meta como
 * referencia tracejada. SVG renderizado no servidor; o tooltip e o <title>
 * nativo de cada ponto. `largura`/`altura` sao unidades do viewBox: use o
 * tamanho em que ele sera exibido para o texto sair no tamanho certo.
 */

const M = { topo: 16, dir: 44, base: 26, esq: 36 };

export function GraficoLinha({
  pontos,
  min,
  max,
  meta,
  rotulo,
  passo,
  largura = 320,
  altura = 150,
}: {
  pontos: { em: Date; valor: number }[];
  min: number;
  max: number;
  meta: number | null;
  rotulo: (v: number) => string;
  passo: number;
  largura?: number;
  altura?: number;
}) {
  if (pontos.length === 0) {
    return <p className="text-sm text-apagado">Sem medições ainda</p>;
  }

  const L = largura;
  const A = altura;
  const t0 = pontos[0].em.getTime();
  const t1 = Math.max(pontos[pontos.length - 1].em.getTime(), t0 + 1);
  const x = (t: number) => M.esq + ((t - t0) / (t1 - t0)) * (L - M.esq - M.dir);
  const y = (v: number) => M.topo + (1 - (v - min) / (max - min)) * (A - M.topo - M.base);

  const linhasGrade: number[] = [];
  for (let v = min; v <= max + 1e-9; v += passo) linhasGrade.push(v);

  const caminho = pontos.map((p, i) => `${i ? "L" : "M"}${x(p.em.getTime()).toFixed(1)},${y(p.valor).toFixed(1)}`).join("");
  const area = `${caminho}L${x(t1).toFixed(1)},${y(min).toFixed(1)}L${x(t0).toFixed(1)},${y(min).toFixed(1)}Z`;
  const ultimo = pontos[pontos.length - 1];
  const data = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label={`Medições de ${data(pontos[0].em)} a ${data(ultimo.em)}; última ${rotulo(ultimo.valor)}`}>
      {linhasGrade.map((v) => (
        <g key={v}>
          <line x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} className="stroke-borda" />
          <text x={M.esq - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-apagado text-[11px] tabular-nums">
            {rotulo(v)}
          </text>
        </g>
      ))}

      {/* area muito leve so para dar peso a serie */}
      <path d={area} className="fill-marca/8" />

      {meta !== null ? (
        <g>
          <line x1={M.esq} x2={L - M.dir} y1={y(meta)} y2={y(meta)} strokeDasharray="5 4" className="stroke-destaque" strokeWidth="1.5" />
          <text x={M.esq + 4} y={y(meta)} dy="-0.5em" className="fill-destaque text-[11px] font-medium">
            meta {rotulo(meta)}
          </text>
        </g>
      ) : null}

      <path d={caminho} fill="none" className="stroke-marca" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

      {pontos.map((p, i) => (
        <g key={i}>
          <circle cx={x(p.em.getTime())} cy={y(p.valor)} r="3.5" className="fill-marca stroke-painel" strokeWidth="2" />
          {/* alvo de hover maior que o ponto */}
          <circle cx={x(p.em.getTime())} cy={y(p.valor)} r="10" fill="transparent">
            <title>{`${data(p.em)}: ${rotulo(p.valor)}`}</title>
          </circle>
        </g>
      ))}

      <text x={x(ultimo.em.getTime()) + 8} y={y(ultimo.valor)} dy="0.32em" className="fill-foreground text-[12px] font-semibold tabular-nums">
        {rotulo(ultimo.valor)}
      </text>

      <text x={M.esq} y={A - 6} className="fill-apagado text-[11px]">{data(pontos[0].em)}</text>
      <text x={L - M.dir} y={A - 6} textAnchor="end" className="fill-apagado text-[11px]">{data(ultimo.em)}</text>
    </svg>
  );
}
