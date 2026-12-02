/** Iniciais do paciente num circulo; apagado para alta, inativo ou anonimizado (sem nome). */
export function Iniciais({ nome, apagado, grande = false }: { nome: string | null; apagado: boolean; grande?: boolean }) {
  const iniciais = (nome ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${grande ? "size-12 text-base" : "size-9 text-xs"} ${
        apagado ? "bg-foreground/6 text-apagado" : "bg-marca-suave text-marca"
      }`}
    >
      {iniciais || "—"}
    </span>
  );
}
