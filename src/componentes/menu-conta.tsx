"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { SeletorTema } from "./seletor-tema";

/** "Dra. Marina Teixeira" -> "MT": titulo abreviado nao vira inicial. */
function iniciais(nome: string): string {
  return nome
    .split(" ")
    .filter((p) => p && !p.endsWith("."))
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

/**
 * Menu da conta: nome, tema e Sair. `<details>` nativo abre e fecha sem
 * estado; o efeito so fecha ao tocar fora ou apertar Esc.
 */
export function MenuConta({ nome }: { nome: string }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const fechar = (evento: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (evento instanceof KeyboardEvent ? evento.key === "Escape" : !el.contains(evento.target as Node)) {
        el.open = false;
      }
    };
    document.addEventListener("pointerdown", fechar);
    document.addEventListener("keydown", fechar);
    return () => {
      document.removeEventListener("pointerdown", fechar);
      document.removeEventListener("keydown", fechar);
    };
  }, []);

  return (
    <details ref={menu} className="group relative">
      <summary
        aria-label="Conta: tema e sair"
        className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-marca [&::-webkit-details-marker]:hidden"
      >
        <span className="hidden max-w-48 truncate text-sm font-medium sm:block">{nome}</span>
        <span className="flex size-11 items-center justify-center rounded-full border border-borda bg-painel text-sm font-semibold text-marca transition-colors group-open:border-marca">
          {iniciais(nome) || "—"}
        </span>
      </summary>
      <div className="absolute right-0 z-30 mt-2 flex w-64 flex-col gap-3 rounded-xl border border-borda bg-painel p-4 shadow-lg">
        {/* No computador o nome ja aparece ao lado do botao. */}
        <p className="truncate text-sm font-medium sm:hidden">{nome}</p>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-apagado">Tema</span>
          <SeletorTema className="self-start" />
        </div>
        <Link
          href="/sair"
          className="flex min-h-11 items-center border-t border-borda pt-3 text-sm text-secundario hover:text-foreground"
        >
          Sair
        </Link>
      </div>
    </details>
  );
}
