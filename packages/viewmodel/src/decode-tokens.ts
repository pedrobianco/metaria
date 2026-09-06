/**
 * SDD-11 (RF-VM-5, CA-VM-3) — uma linha por token do informe, incluindo os não reconhecidos.
 *
 * Classificação independente da máquina de estados do parser: o parser já consumiu os tokens e
 * não expõe "em que leitor cada um caiu". Para exibição, um classificador por padrão é suficiente
 * — não precisa reproduzir o motor de leitores, só rotular o token de forma legível.
 */

import { normalizeRaw, tokenize } from '@metar/core';
import type { Diagnostics } from '@metar/core';
import type { DecodedToken } from './types.ts';

const PATTERNS: readonly [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(METAR|SPECI)$/, () => 'tipo de informe'],
  [/^(COR|AMD|RTD)$/, (m) => ({ COR: 'informe corrigido', AMD: 'informe emendado', RTD: 'informe atrasado' })[m[1] as 'COR' | 'AMD' | 'RTD']],
  [/^[A-Z][A-Z0-9]{3}$/, (m) => `indicador de localidade ${m[0]}`],
  [/^(\d{2})(\d{2})(\d{2})Z$/, (m) => `dia ${m[1]}, ${m[2]}:${m[3]} UTC`],
  [/^NIL$/, () => 'informe ausente'],
  [/^AUTO$/, () => 'estação automática'],
  [/^(\d{3}|VRB|\/\/\/)(P?\d{2,3}|\/\/)(G(P?\d{2,3}))?(KT|MPS|KMH)$/, () => 'vento'],
  [/^\d{3}V\d{3}$/, () => 'variação de direção do vento'],
  [/^CAVOK$/, () => 'teto e visibilidade OK'],
  [/^\d{4}(NDV)?$/, () => 'visibilidade horizontal'],
  [/^(M|P)?(\d{1,2}\/\d{1,2}|\d{1,2})SM$/, () => 'visibilidade em milhas terrestres'],
  [/^\d{4}(N|NE|E|SE|S|SW|W|NW)$/, () => 'visibilidade mínima direcional'],
  [/^R\d{2}[LCR]?\/[MP]?\d{3,4}(V[MP]?\d{3,4})?(FT)?[UDN]?$/, () => 'alcance visual da pista (RVR)'],
  [/^(-|\+|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+$/, () => 'tempo presente'],
  [/^RE/, () => 'tempo recente'],
  [/^(FEW|SCT|BKN|OVC|\/\/\/)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/, () => 'camada de nuvem'],
  [/^VV(\d{3}|\/\/\/)$/, () => 'visibilidade vertical'],
  [/^(NSC|NCD|SKC|CLR)$/, () => 'interpretação de céu'],
  [/^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$/, () => 'temperatura e ponto de orvalho'],
  [/^Q(\d{4}|\/{4})$/, () => 'pressão QNH em hectopascais'],
  [/^A(\d{4}|\/{4})$/, () => 'pressão em polegadas de mercúrio'],
  [/^WS/, () => 'cortante do vento'],
  [/^W/, () => 'temperatura e estado do mar'],
  [/^R(\d{2}[LCR]?|\d{2}|\/)\/(SNOCLO|CLRD|[\d\/]{6})/, () => 'estado da pista'],
  [/^NOSIG$/, () => 'sem variação significativa prevista'],
  [/^(BECMG|TEMPO)$/, () => 'início de grupo de tendência'],
  [/^(FM|TL|AT)\d{4}$/, () => 'horário da tendência'],
  [/^NSW$/, () => 'sem tempo significativo previsto'],
  [/^RMK$/, () => 'início das observações suplementares (RMK)'],
];

function explain(value: string): string {
  for (const [pattern, fn] of PATTERNS) {
    const m = value.match(pattern);
    if (m !== null) return fn(m);
  }
  return 'observação suplementar (RMK) ou grupo não catalogado';
}

export function decodeTokens(raw: string, diagnostics: Diagnostics): DecodedToken[] {
  const { text } = normalizeRaw(raw);
  const tokens = tokenize(text);
  const unrecognizedIndices = new Set(diagnostics.unrecognized.map((u) => u.index));

  return tokens.map((t) => ({
    token: t.value,
    explanation: unrecognizedIndices.has(t.index) ? 'não reconhecido' : explain(t.value),
  }));
}
