/** SDD-07 — tipos do motor de regras de destaque. */

import type { EnrichedObservation } from '../enrich/types.ts';
import type { HighlightStrings } from './strings.ts';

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
   * RNF-GEN-7 — a regra decide *se* aplica e com quais números; o texto vem da tabela do idioma
   * (`strings.ts`). Antes o texto era pt-BR embutido aqui, o que deixava o app metade em português
   * e metade no idioma escolhido: só a casca (botões, telas) era traduzida.
   */
  message(o: EnrichedObservation, strings: HighlightStrings): string;
  basis: string;
}
