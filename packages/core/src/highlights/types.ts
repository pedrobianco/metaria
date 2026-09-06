/** SDD-07 — tipos do motor de regras de destaque. */

import type { EnrichedObservation } from '../enrich/types.ts';

export type Severity = 'INFO' | 'ATENCAO' | 'DESTAQUE';

export type HighlightCategory =
  | 'VENTO'
  | 'VISIBILIDADE'
  | 'TETO'
  | 'CONVECCAO'
  | 'PRECIPITACAO'
  | 'PISTA'
  | 'INFORME';

export interface Highlight {
  id: string;
  severity: Severity;
  category: HighlightCategory;
  /** Chave semântica de ícone — a escolha do glifo é da camada de interface (SDD-11), não do core. */
  icon: string;
  text: string;
  basis: string;
}

export interface HighlightRule {
  id: string;
  severity: Severity;
  category: HighlightCategory;
  icon: string;
  applies(o: EnrichedObservation): boolean;
  /**
   * Texto final em pt-BR. A spec descreve isto como "chave i18n + parâmetros", mas não existe
   * infraestrutura de i18n em nenhuma parte do código ainda (é trabalho de SDD-11) — igual a
   * `validate.ts`, que já devolve mensagens de aviso prontas em português. Quando SDD-11 construir
   * o catálogo de traduções, ele envolve esta camada; não faz sentido antecipar isso agora.
   */
  message(o: EnrichedObservation): string;
  basis: string;
}
