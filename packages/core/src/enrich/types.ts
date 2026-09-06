/**
 * SDD-06 — tipos do enrichment.
 *
 * `RunwayHeadingInput` repete a forma de `Runway` do pacote `@metar/airports`
 * de propósito, em vez de importar de lá: `core` é puro e sem dependências
 * de runtime (RNF-GEN-1, RNF-REP-2) — a compatibilidade é estrutural, não
 * por import.
 */

import type { NormalizedObservation } from '../types.ts';

export interface RunwayHeadingInput {
  ident: string;
  heading: number;
  headingRef: 'TRUE' | 'MAGNETIC';
}

export interface EnrichContext {
  now: Date;
  airportElevationFt?: number;
  runways?: readonly RunwayHeadingInput[];
  /** Só necessária se algum runway vier com `headingRef: 'MAGNETIC'` — RF-ENR-13. */
  magneticDeclinationDeg?: number;
}

export type FlightCategory = 'VFR' | 'MVFR' | 'IFR' | 'LIFR';

export interface Ceiling {
  baseFt: number;
  fromVerticalVisibility: boolean;
}

export interface EnrichedPressure {
  hPa: number;
  inHg: number;
  convertedFrom: 'hPa' | 'inHg';
}

export interface RunwayWindComponent {
  runwayIdent: string;
  runwayHeadingRef: 'TRUE' | 'MAGNETIC_CONVERTED';
  /** RF-ENR-14 — VRB não tem componente único; `crosswind` carrega o pior caso (= velocidade). */
  indeterminate?: 'VRB';
  /** `< 0` é vento de cauda — RF-ENR-11. Ausente só quando `indeterminate === 'VRB'`. */
  headwind?: number;
  /** Sempre não negativo; o lado vai em `side`. */
  crosswind: number;
  side: 'LEFT' | 'RIGHT';
  speedQualifier?: 'ABOVE';
  gust?: { headwind: number; crosswind: number; side: 'LEFT' | 'RIGHT' };
  variationRange?: { minCrosswindKt: number; maxCrosswindKt: number };
}

export interface EnrichedObservation {
  source: NormalizedObservation;
  ceiling?: Ceiling;
  lowestCloudFt?: number;
  hasConvectiveCloud: boolean;
  visibilityMeters?: number;
  spreadC?: number;
  relativeHumidityPct?: number;
  pressure?: EnrichedPressure;
  pressureAltitudeFt?: number;
  densityAltitudeFt?: number;
  ageMinutes?: number;
  stale: boolean;
  flightCategory?: FlightCategory;
  runwayComponents: RunwayWindComponent[];
}
