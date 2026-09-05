/** SDD-03 — Contrato dos leitores de grupo. */

import type { TokenCursor } from './tokenizer.ts';
import type {
  CloudInterpretation,
  CloudLayer,
  Diagnostics,
  Maybe,
  NormalizedObservation,
  ObservedAt,
  ParseMode,
  Pressure,
  RvrGroup,
  Supplementary,
  Trend,
  Visibility,
  WeatherGroup,
  Wind,
} from './types.ts';

/** Observação em construção: os mesmos campos, mas mutáveis. */
export interface MutableObservation {
  reportType: 'METAR' | 'SPECI';
  modifiers: { corrected: boolean; amended: boolean; automated: boolean; missing: boolean };
  station?: { icao: string };
  observedAt?: ObservedAt;
  wind?: Wind;
  visibility?: Visibility;
  cavok: boolean;
  rvr: RvrGroup[];
  weather: WeatherGroup[];
  clouds: CloudLayer[];
  cloudInterpretation?: CloudInterpretation;
  verticalVisibilityFt?: Maybe<number>;
  temperatureC?: Maybe<number>;
  dewPointC?: Maybe<number>;
  pressure?: Pressure;
  supplementary: Supplementary;
  trends: Trend[];
  remarks?: { raw: string };
}

export interface ParseContext {
  mode: ParseMode;
  /** RNF-GEN-1 — o instante entra como parâmetro; o core não lê o relógio. */
  now: Date;
  /** Instante absoluto fornecido pelo provedor, quando houver. RF-GW-6 */
  observedAtHint?: Date;
  obs: MutableObservation;
  diagnostics: Diagnostics;
}

export interface GroupReader {
  id: string;
  repeatable: boolean;
  maxOccurrences?: number;
  /** RF-ENG-1 — pode inspecionar mais de um token. */
  matches(cursor: TokenCursor, ctx: ParseContext): boolean;
  /** RF-ENG-2 — consome ao menos um token quando `matches` foi verdadeiro. */
  read(cursor: TokenCursor, ctx: ParseContext): void;
}

export function emptyObservation(): MutableObservation {
  return {
    reportType: 'METAR',
    modifiers: { corrected: false, amended: false, automated: false, missing: false },
    cavok: false,
    rvr: [],
    weather: [],
    clouds: [],
    supplementary: { recentWeather: [], runwayState: [] },
    trends: [],
  };
}

export function emptyDiagnostics(): Diagnostics {
  return { unrecognized: [], warnings: [], strictModeWouldFail: false };
}

export function warn(ctx: ParseContext, code: string, message: string, token?: string): void {
  ctx.diagnostics.warnings.push(token === undefined ? { code, message } : { code, message, token });
}

/** Monta a observação final a partir do acumulador mutável. */
export function finalize(
  raw: string,
  obs: MutableObservation,
  diagnostics: Diagnostics,
): NormalizedObservation {
  return {
    raw,
    reportType: obs.reportType,
    modifiers: obs.modifiers,
    ...(obs.station !== undefined ? { station: obs.station } : {}),
    ...(obs.observedAt !== undefined ? { observedAt: obs.observedAt } : {}),
    ...(obs.wind !== undefined ? { wind: obs.wind } : {}),
    ...(obs.visibility !== undefined ? { visibility: obs.visibility } : {}),
    cavok: obs.cavok,
    rvr: obs.rvr,
    weather: obs.weather,
    clouds: obs.clouds,
    ...(obs.cloudInterpretation !== undefined
      ? { cloudInterpretation: obs.cloudInterpretation }
      : {}),
    ...(obs.verticalVisibilityFt !== undefined
      ? { verticalVisibilityFt: obs.verticalVisibilityFt }
      : {}),
    ...(obs.temperatureC !== undefined ? { temperatureC: obs.temperatureC } : {}),
    ...(obs.dewPointC !== undefined ? { dewPointC: obs.dewPointC } : {}),
    ...(obs.pressure !== undefined ? { pressure: obs.pressure } : {}),
    supplementary: obs.supplementary,
    trends: obs.trends,
    ...(obs.remarks !== undefined ? { remarks: obs.remarks } : {}),
    diagnostics,
  };
}
