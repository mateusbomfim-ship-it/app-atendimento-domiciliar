/** Casa (o domicilio) com a linha de evolucao subindo dentro dela. */
export function Logo({ className = "h-7" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 32 32" className="h-full w-auto" aria-hidden="true">
        <path
          d="M7 26V15L16 7l9 8v11z"
          fill="none"
          stroke="var(--marca)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 22l3.5-3.5 2.5 2 5-5"
          fill="none"
          stroke="var(--destaque)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[1.15em] font-semibold tracking-tight leading-none">
        Tera<span className="text-marca">Lar</span>
      </span>
    </span>
  );
}
