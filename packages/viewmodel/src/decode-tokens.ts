/**
 * SDD-11 (RF-VM-5, CA-VM-3) — uma linha por token do informe, incluindo os não reconhecidos.
 *
 * Classificação independente da máquina de estados do parser: o parser já consumiu os tokens e
 * não expõe "em que leitor cada um caiu". Para exibição, um classificador por padrão é suficiente
 * — não precisa reproduzir o motor de leitores, só rotular o token de forma legível.
 */

import { normalizeRaw, tokenize } from '@metar/core';
import type { Diagnostics } from '@metar/core';
import type { ViewModelStrings } from './strings.ts';
import type { DecodedToken } from './types.ts';

type Explain = (m: RegExpMatchArray, s: ViewModelStrings) => string;

const PATTERNS: readonly [RegExp, Explain][] = [
  [/^(METAR|SPECI)$/, (_m, s) => s.tokens.reportType],
  [/^(COR|AMD|RTD)$/, (m, s) => ({ COR: s.tokens.corrected, AMD: s.tokens.amended, RTD: s.tokens.delayed })[m[1] as 'COR' | 'AMD' | 'RTD']],
  [/^[A-Z][A-Z0-9]{3}$/, (m, s) => s.tokens.station(m[0])],
  [/^(\d{2})(\d{2})(\d{2})Z$/, (m, s) => s.tokens.observedAt(m[1]!, m[2]!, m[3]!)],
  [/^NIL$/, (_m, s) => s.tokens.nil],
  [/^AUTO$/, (_m, s) => s.tokens.auto],
  [/^(\d{3}|VRB|\/\/\/)(P?\d{2,3}|\/\/)(G(P?\d{2,3}))?(KT|MPS|KMH)$/, (_m, s) => s.tokens.wind],
  [/^\d{3}V\d{3}$/, (_m, s) => s.tokens.windVariation],
  [/^CAVOK$/, (_m, s) => s.tokens.cavok],
  [/^\d{4}(NDV)?$/, (_m, s) => s.tokens.visibility],
  [/^(M|P)?(\d{1,2}\/\d{1,2}|\d{1,2})SM$/, (_m, s) => s.tokens.visibilityMiles],
  [/^\d{4}(N|NE|E|SE|S|SW|W|NW)$/, (_m, s) => s.tokens.minimumVisibility],
  [/^R\d{2}[LCR]?\/[MP]?\d{3,4}(V[MP]?\d{3,4})?(FT)?[UDN]?$/, (_m, s) => s.tokens.rvr],
  [/^(-|\+|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+$/, (_m, s) => s.tokens.presentWeather],
  [/^RE/, (_m, s) => s.tokens.recentWeather],
  [/^(FEW|SCT|BKN|OVC|\/\/\/)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/, (_m, s) => s.tokens.cloudLayer],
  [/^VV(\d{3}|\/\/\/)$/, (_m, s) => s.tokens.verticalVisibility],
  [/^(NSC|NCD|SKC|CLR)$/, (_m, s) => s.tokens.skyInterpretation],
  [/^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$/, (_m, s) => s.tokens.temperatureDewPoint],
  [/^Q(\d{4}|\/{4})$/, (_m, s) => s.tokens.pressureHPa],
  [/^A(\d{4}|\/{4})$/, (_m, s) => s.tokens.pressureInHg],
  [/^WS/, (_m, s) => s.tokens.windShear],
  [/^W/, (_m, s) => s.tokens.seaState],
  [/^R(\d{2}[LCR]?|\d{2}|\/)\/(SNOCLO|CLRD|[\d\/]{6})/, (_m, s) => s.tokens.runwayState],
  [/^NOSIG$/, (_m, s) => s.tokens.nosig],
  [/^(BECMG|TEMPO)$/, (_m, s) => s.tokens.trendStart],
  [/^(FM|TL|AT)\d{4}$/, (_m, s) => s.tokens.trendTime],
  [/^NSW$/, (_m, s) => s.tokens.nsw],
  [/^RMK$/, (_m, s) => s.tokens.remarks],
];

function explain(value: string, s: ViewModelStrings): string {
  for (const [pattern, fn] of PATTERNS) {
    const m = value.match(pattern);
    if (m !== null) return fn(m, s);
  }
  return s.tokens.uncatalogued;
}

export function decodeTokens(raw: string, diagnostics: Diagnostics, s: ViewModelStrings): DecodedToken[] {
  const { text } = normalizeRaw(raw);
  const tokens = tokenize(text);
  const unrecognizedIndices = new Set(diagnostics.unrecognized.map((u) => u.index));

  return tokens.map((t) => ({
    token: t.value,
    explanation: unrecognizedIndices.has(t.index) ? s.tokenUnrecognized : explain(t.value, s),
  }));
}
