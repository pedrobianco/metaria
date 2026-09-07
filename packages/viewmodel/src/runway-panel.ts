/** SDD-11 (RF-UI-2, RF-UI-6) — painel de pista: proa/cauda, cruzado com lado, rajada, faixa de variação. */

import type { EnrichedObservation, RunwayWindComponent } from '@metar/core';
import type { ViewModelStrings } from './strings.ts';
import type { RunwayComponentView, RunwayPanel } from './types.ts';

function toView(c: RunwayWindComponent, s: ViewModelStrings): RunwayComponentView {
  const headwind = c.headwind ?? 0;
  // `headwindLabel`/`crosswindSide` são códigos, não texto de tela: a interface já os traduz
  // (RunwayPanel.tsx). Só as linhas de prosa abaixo precisam sair no idioma escolhido.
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
    view.gustLine = s.gustLine(
      g.headwind < 0 ? s.headwindLabel.cauda : s.headwindLabel.proa,
      Math.round(Math.abs(g.headwind)),
      Math.round(g.crosswind),
      g.side === 'LEFT' ? s.sideLeft : s.sideRight,
    );
  }
  if (c.variationRange !== undefined) {
    view.variationLine = s.variationLine(Math.round(c.variationRange.minCrosswindKt), Math.round(c.variationRange.maxCrosswindKt));
  }
  return view;
}

/** RF-UI-2 — sugestão de melhor pista (menor cruzado), sempre rotulada como sugestão. */
function suggestBest(components: readonly RunwayWindComponent[]): string | undefined {
  if (components.length === 0) return undefined;
  const best = [...components].sort((a, b) => a.crosswind - b.crosswind)[0];
  return best?.runwayIdent;
}

export function buildRunwayPanel(e: EnrichedObservation, s: ViewModelStrings, selectedIdent?: string): RunwayPanel | null {
  if (e.runwayComponents.length === 0) return null;
  const suggested = suggestBest(e.runwayComponents);
  const selected = selectedIdent ?? suggested ?? e.runwayComponents[0]!.runwayIdent;
  return {
    selected,
    ...(suggested !== undefined ? { suggestedIdent: suggested } : {}),
    components: e.runwayComponents.map((c) => toView(c, s)),
  };
}
