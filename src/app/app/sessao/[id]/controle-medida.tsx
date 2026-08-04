"use client";

import type { TipoMedida } from "@/dados/objetivo";

/**
 * O controle certo para cada tipo de medida.
 *
 * Regra de ouro desta tela: um valor = um toque. Nada de slider (impreciso com
 * o polegar), nada de select (abre camada do sistema), nada de confirmar.
 *
 * Alvos com no minimo 44px — aqui `min-h-14` (56px), porque a pessoa esta de
 * pe, com uma mao, e frequentemente com a crianca puxando a outra.
 */

const ESCALA = [1, 2, 3, 4, 5];

const BASE_BOTAO =
  "min-h-14 flex-1 rounded-md border text-lg font-semibold transition-none";
const NAO_SELECIONADO = "border-zinc-300 dark:border-zinc-700";
const SELECIONADO = "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900";

export function ControleMedida({
  tipoMedida,
  valor,
  aoEscolher,
  rotuloObjetivo,
}: {
  tipoMedida: TipoMedida;
  valor: string;
  aoEscolher: (valor: string) => void;
  rotuloObjetivo: string;
}) {
  if (tipoMedida === "escala_1_5") {
    return (
      <div className="flex gap-2" role="group" aria-label={`Nota de ${rotuloObjetivo}`}>
        {ESCALA.map((numero) => {
          const escolhido = valor === String(numero);
          return (
            <button
              key={numero}
              type="button"
              aria-pressed={escolhido}
              onClick={() => aoEscolher(escolhido ? "" : String(numero))}
              className={`${BASE_BOTAO} ${escolhido ? SELECIONADO : NAO_SELECIONADO}`}
            >
              {numero}
            </button>
          );
        })}
      </div>
    );
  }

  if (tipoMedida === "binario") {
    return (
      <div className="flex gap-2" role="group" aria-label={`Resposta de ${rotuloObjetivo}`}>
        {[
          { valorInterno: "1", rotulo: "Sim" },
          { valorInterno: "0", rotulo: "Nao" },
        ].map((opcao) => {
          const escolhido = valor === opcao.valorInterno;
          return (
            <button
              key={opcao.valorInterno}
              type="button"
              aria-pressed={escolhido}
              onClick={() => aoEscolher(escolhido ? "" : opcao.valorInterno)}
              className={`${BASE_BOTAO} ${escolhido ? SELECIONADO : NAO_SELECIONADO}`}
            >
              {opcao.rotulo}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        step={1}
        value={valor}
        onChange={(evento) => aoEscolher(evento.target.value)}
        aria-label={`Percentual de ${rotuloObjetivo}`}
        className="min-h-14 w-32 rounded-md border border-zinc-300 px-3 text-lg outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
      />
      <span className="text-lg">%</span>
    </div>
  );
}
