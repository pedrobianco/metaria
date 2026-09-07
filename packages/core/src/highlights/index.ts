/** SDD-07 — motor de regras de destaque. */

import type { EnrichedObservation } from '../enrich/types.ts';
import { DEFAULT_LOCALE, type Locale } from '../i18n.ts';
import { HIGHLIGHT_CONFIG } from './config.ts';
import { COMBINED_CONDITIONS_RULE, RULES } from './rules.ts';
import { highlightStringsFor, type HighlightStrings } from './strings.ts';
import type { Highlight, HighlightRule, Severity } from './types.ts';

export * from './types.ts';
export { HIGHLIGHT_CONFIG } from './config.ts';
export { COMBINED_CONDITIONS_RULE, RULES } from './rules.ts';
export { highlightStringsFor, type HighlightStrings } from './strings.ts';

const SEVERITY_ORDER: Record<Severity, number> = { DESTAQUE: 0, ATENCAO: 1, INFO: 2 };

function toHighlight(rule: HighlightRule, o: EnrichedObservation, s: HighlightStrings): Highlight {
  return { id: rule.id, severity: rule.severity, category: rule.category, icon: rule.icon, text: rule.message(o, s), basis: rule.basis };
}

/** RF-HL-19 — ordena por severidade (DESTAQUE → ATENCAO → INFO), depois pela ordem da tabela.
 * RNF-GEN-7 — o texto sai no idioma pedido; sem `locale`, pt-BR. */
export function evaluateHighlights(o: EnrichedObservation, opts: { locale?: Locale } = {}): Highlight[] {
  const s = highlightStringsFor(opts.locale ?? DEFAULT_LOCALE);
  const direct = RULES.filter((r) => r.applies(o)).map((r) => toHighlight(r, o, s));

  // RF-HL-14 — condições combinadas: depende do resultado das outras regras, não da observação sozinha.
  const atencaoCount = direct.filter((h) => h.severity === 'ATENCAO').length;
  const combined = atencaoCount >= HIGHLIGHT_CONFIG.condicoesCombinadasMinimo.value
    ? [toHighlight(COMBINED_CONDITIONS_RULE, o, s)]
    : [];

  return [...direct, ...combined].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** Catálogo completo de regras, incluindo a composta — para o teste de vocabulário proibido (CA-HL-1). */
export function allRules(): readonly HighlightRule[] {
  return [...RULES, COMBINED_CONDITIONS_RULE];
}
