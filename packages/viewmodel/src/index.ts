/** @metar/viewmodel — NormalizedObservation + EnrichedObservation + destaques → WeatherViewModel (SDD-11). */

import { DEFAULT_LOCALE, type EnrichedObservation, type Highlight, type Locale, type NormalizedObservation } from '@metar/core';
import { buildBlocks } from './blocks.ts';
import { decodeTokens } from './decode-tokens.ts';
import { buildRunwayPanel } from './runway-panel.ts';
import { viewModelStringsFor, type ViewModelStrings } from './strings.ts';
import type { WeatherViewModel } from './types.ts';

export * from './types.ts';
export { buildBlocks } from './blocks.ts';
export { decodeTokens } from './decode-tokens.ts';
export { buildRunwayPanel } from './runway-panel.ts';
export { viewModelStringsFor, type ViewModelStrings } from './strings.ts';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function observedLabel(obs: NormalizedObservation, s: ViewModelStrings): string {
  const at = obs.observedAt;
  if (at === undefined) return s.observedAtUnknown;
  if (at.resolvedUtc !== undefined) {
    const d = new Date(at.resolvedUtc);
    return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
  }
  return s.observedApproximate(at.dayOfMonth, pad2(at.hourUtc), pad2(at.minuteUtc));
}

function ageLabel(ageMinutes: number | undefined, s: ViewModelStrings): string {
  if (ageMinutes === undefined) return s.ageUnknown;
  const rounded = Math.round(ageMinutes);
  if (rounded < 1) return s.ageJustNow;
  return s.ageMinutes(rounded);
}

function badgesOf(obs: NormalizedObservation): WeatherViewModel['header']['badges'] {
  const badges: WeatherViewModel['header']['badges'] = [];
  if (obs.modifiers.automated) badges.push('AUTO');
  if (obs.modifiers.corrected) badges.push('COR');
  if (obs.reportType === 'SPECI') badges.push('SPECI');
  if (obs.modifiers.missing) badges.push('NIL');
  return badges;
}

export interface AirportInfo {
  icao: string;
  name: string;
  city?: string;
  country: string;
}

/**
 * RNF-GEN-7 — todo texto sai no idioma pedido; sem `locale`, pt-BR. Os destaques já chegam
 * prontos de `evaluateHighlights`, que recebe o mesmo idioma (SDD-07).
 */
export function buildViewModel(
  obs: NormalizedObservation,
  enriched: EnrichedObservation,
  highlights: readonly Highlight[],
  airport: AirportInfo,
  opts: { selectedRunway?: string; locale?: Locale } = {},
): WeatherViewModel {
  const s = viewModelStringsFor(opts.locale ?? DEFAULT_LOCALE);
  return {
    header: {
      icao: airport.icao,
      name: airport.name,
      ...(airport.city !== undefined ? { city: airport.city } : {}),
      country: airport.country,
      observedLabel: observedLabel(obs, s),
      ageLabel: ageLabel(enriched.ageMinutes, s),
      stale: enriched.stale,
      badges: badgesOf(obs),
      raw: obs.raw,
    },
    highlights: highlights.map((h) => ({ id: h.id, severity: h.severity, icon: h.icon, text: h.text })),
    blocks: buildBlocks(obs, enriched, s),
    runway: buildRunwayPanel(enriched, s, opts.selectedRunway),
    decoded: decodeTokens(obs.raw, obs.diagnostics, s),
    attribution: [...s.attribution],
    disclaimer: s.disclaimer,
  };
}
