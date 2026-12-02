import { GraficoLinha } from "@/componentes/grafico-linha";
import { ESCALA, type ObjetivoComMedicoes } from "@/lib/evolucao";

/**
 * Grafico de um objetivo em tres larguras de viewBox, escolhidas pela largura
 * do CONTAINER (nao da tela): o texto do SVG fica perto de 11px tanto no
 * painel estreito do tablet quanto no detalhe largo do desktop.
 */
export function GraficoObjetivo({ objetivo, principal = false }: { objetivo: ObjetivoComMedicoes; principal?: boolean }) {
  const escala = ESCALA[objetivo.tipoMedida];
  const binario = objetivo.tipoMedida === "binario";
  // Em sim/nao a meta e sempre "Sim" e a linha cobriria o proprio nivel do Sim.
  const meta = binario ? null : objetivo.meta;
  const props = { pontos: objetivo.pontos, min: escala.min, max: escala.max, passo: escala.passo, meta, rotulo: escala.rotulo };
  // sim/nao tem so dois niveis: uma faixa baixa basta
  const fator = binario ? 0.55 : principal ? 1.35 : 0.85;
  return (
    <div className="@container">
      <div className="@lg:hidden"><GraficoLinha {...props} largura={340} altura={Math.round(170 * fator)} /></div>
      <div className="hidden @lg:block @3xl:hidden"><GraficoLinha {...props} largura={520} altura={Math.round(190 * fator)} /></div>
      <div className="hidden @3xl:block"><GraficoLinha {...props} largura={740} altura={Math.round(200 * fator)} /></div>
    </div>
  );
}
