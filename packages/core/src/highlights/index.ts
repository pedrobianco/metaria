/** SDD-07 — motor de regras de destaque. */

import type { EnrichedObservation } from '../enrich/types.ts';
import { HIGHLIGHT_CONFIG } from './config.ts';
import { COMBINED_CONDITIONS_RULE, RULES } from './rules.ts';
import type { Highlight, HighlightRule, Severity } from './types.ts';

export * from './types.ts';
export { HIGHLIGHT_CONFIG } from './config.ts';
export { COMBINED_CONDITIONS_RULE, RULES } from './rules.ts';

const SEVERITY_ORDER: Record<Severity, number> = { DESTAQUE: 0, ATENCAO: 1, INFO: 2 };

function toHighlight(rule: HighlightRule, o: EnrichedObservation): Highlight {
  return { id: rule.id, severity: rule.severity, category: rule.category, icon: rule.icon, text: rule.message(o), basis: rule.basis };
}

/** RF-HL-19 — ordena por severidade (DESTAQUE → ATENCAO → INFO), depois pela ordem da tabela. */
export function evaluateHighlights(o: EnrichedObservation): Highlight[] {
  const direct = RULES.filter((r) => r.applies(o)).map((r) => toHighlight(r, o));

  // RF-HL-14 — condições combinadas: depende do resultado das outras regras, não da observação sozinha.
  const atencaoCount = direct.filter((h) => h.severity === 'ATENCAO').length;
  const combined = atencaoCount >= HIGHLIGHT_CONFIG.condicoesCombinadasMinimo.value
    ? [toHighlight(COMBINED_CONDITIONS_RULE, o)]
    : [];

  return [...direct, ...combined].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** Catálogo completo de regras, incluindo a composta — para o teste de vocabulário proibido (CA-HL-1). */
export function allRules(): readonly HighlightRule[] {
  return [...RULES, COMBINED_CONDITIONS_RULE];
}
