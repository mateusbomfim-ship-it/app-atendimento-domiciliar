/**
 * Uma bolinha por semana (mais antiga a esquerda): vazia sem visita, meio cheia
 * com uma, cheia com duas ou mais. Mostra num relance a regularidade do atendimento.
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
          className={`${tamanho} rounded-full ${
            w.total === 0 ? "border border-apagado/50" : w.total === 1 ? "border-2 border-marca bg-marca/35" : "bg-marca"
          }`}
        />
      ))}
    </span>
  );
}
