/**
 * Percentual de objetivos atingidos, num anel. `null` = paciente sem
 * objetivo: anel vazio com travessao, nunca "0%".
 */
export function AnelProgresso({
  valor,
  alerta = false,
  tamanho = 48,
}: {
  valor: number | null;
  /** Pede atencao: o anel sai em terracota em vez do verde da marca. */
  alerta?: boolean;
  tamanho?: number;
}) {
  const traco = tamanho >= 64 ? 7 : 5;
  const raio = (tamanho - traco) / 2;
  const volta = 2 * Math.PI * raio;
  const preenchido = valor === null ? 0 : (Math.min(Math.max(valor, 0), 100) / 100) * volta;
  const centro = tamanho / 2;
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox={`0 0 ${tamanho} ${tamanho}`}
      role="img"
      aria-label={valor === null ? "Sem objetivos" : `${valor}% dos objetivos atingidos`}
      className="shrink-0"
    >
      <circle cx={centro} cy={centro} r={raio} fill="none" strokeWidth={traco} className="stroke-foreground/10" />
      {preenchido > 0 ? (
        <circle
          cx={centro}
          cy={centro}
          r={raio}
          fill="none"
          strokeWidth={traco}
          strokeLinecap="round"
          strokeDasharray={`${preenchido} ${volta}`}
          transform={`rotate(-90 ${centro} ${centro})`}
          className={alerta ? "stroke-destaque" : "stroke-marca"}
        />
      ) : null}
      <text
        x={centro}
        y={centro}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-foreground font-semibold tabular-nums"
        // "100%" tem um digito a mais: menor para nao encostar no anel.
        style={{ fontSize: (tamanho >= 64 ? 15 : 12) * (valor === 100 ? 0.85 : 1) }}
      >
        {valor === null ? "—" : `${valor}%`}
      </text>
    </svg>
  );
}
