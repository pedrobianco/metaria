/** SDD-11 (RF-UI-2, RF-UI-6) — painel de pista: proa/cauda, cruzado com lado, rajada, faixa de variação. */

import type { EnrichedObservation, RunwayWindComponent } from '@metar/core';
import type { RunwayComponentView, RunwayPanel } from './types.ts';

function toView(c: RunwayWindComponent): RunwayComponentView {
  const headwind = c.headwind ?? 0;
  const view: RunwayComponentView = {
    ident: c.runwayIdent,
    headwindLabel: headwind < 0 ? 'cauda' : 'proa',
    headwindKt: Math.round(Math.abs(headwind)),
    crosswindKt: Math.round(c.crosswind),
    crosswindSide: c.side === 'LEFT' ? 'esquerda' : 'direita',
    indeterminateVrb: c.indeterminate === 'VRB',
  };
  if (c.gust !== undefined) {
    const g = c.gust;
    view.gustLine = `rajada: ${g.headwind < 0 ? 'cauda' : 'proa'} ${Math.round(Math.abs(g.headwind))} kt / cruzado ${Math.round(g.crosswind)} kt pela ${g.side === 'LEFT' ? 'esquerda' : 'direita'}`;
  }
  if (c.variationRange !== undefined) {
    view.variationLine = `cruzado entre ${Math.round(c.variationRange.minCrosswindKt)} kt e ${Math.round(c.variationRange.maxCrosswindKt)} kt com a variação do vento`;
  }
  return view;
}

/** RF-UI-2 — sugestão de melhor pista (menor cruzado), sempre rotulada como sugestão. */
function suggestBest(components: readonly RunwayWindComponent[]): string | undefined {
  if (components.length === 0) return undefined;
  const best = [...components].sort((a, b) => a.crosswind - b.crosswind)[0];
  return best?.runwayIdent;
}

export function buildRunwayPanel(e: EnrichedObservation, selectedIdent?: string): RunwayPanel | null {
  if (e.runwayComponents.length === 0) return null;
  const suggested = suggestBest(e.runwayComponents);
  const selected = selectedIdent ?? suggested ?? e.runwayComponents[0]!.runwayIdent;
  return {
    selected,
    ...(suggested !== undefined ? { suggestedIdent: suggested } : {}),
    components: e.runwayComponents.map(toView),
  };
}
