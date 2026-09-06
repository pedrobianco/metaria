/** @metar/viewmodel — NormalizedObservation + EnrichedObservation + destaques → WeatherViewModel (SDD-11). */

import type { EnrichedObservation, Highlight, NormalizedObservation } from '@metar/core';
import { buildBlocks } from './blocks.ts';
import { decodeTokens } from './decode-tokens.ts';
import { buildRunwayPanel } from './runway-panel.ts';
import type { WeatherViewModel } from './types.ts';

export * from './types.ts';
export { buildBlocks } from './blocks.ts';
export { decodeTokens } from './decode-tokens.ts';
export { buildRunwayPanel } from './runway-panel.ts';

const ATTRIBUTION = [
  'NOAA / Aviation Weather Center',
  'DECEA / REDEMET',
  'OurAirports (domínio público, sem garantia de exatidão)',
];

/** RF-VM-6 / RNF-GEN-6 — constante, sempre presente, nunca afirma aptidão operacional. */
const DISCLAIMER =
  'O Metaria descreve as condições relatadas no METAR. Não calcula desempenho, não compara ' +
  'com limites de aeronave e não avalia aptidão operacional.';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function observedLabel(obs: NormalizedObservation): string {
  const at = obs.observedAt;
  if (at === undefined) return 'instante não determinado (informe truncado)';
  if (at.resolvedUtc !== undefined) {
    const d = new Date(at.resolvedUtc);
    return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
  }
  return `dia ${at.dayOfMonth}, ${pad2(at.hourUtc)}:${pad2(at.minuteUtc)} UTC (data aproximada)`;
}

function ageLabel(ageMinutes: number | undefined): string {
  if (ageMinutes === undefined) return 'idade desconhecida';
  const rounded = Math.round(ageMinutes);
  if (rounded < 1) return 'agora mesmo';
  if (rounded === 1) return 'há 1 min';
  return `há ${rounded} min`;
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

export function buildViewModel(
  obs: NormalizedObservation,
  enriched: EnrichedObservation,
  highlights: readonly Highlight[],
  airport: AirportInfo,
  opts: { selectedRunway?: string } = {},
): WeatherViewModel {
  return {
    header: {
      icao: airport.icao,
      name: airport.name,
      ...(airport.city !== undefined ? { city: airport.city } : {}),
      country: airport.country,
      observedLabel: observedLabel(obs),
      ageLabel: ageLabel(enriched.ageMinutes),
      stale: enriched.stale,
      badges: badgesOf(obs),
      raw: obs.raw,
    },
    highlights: highlights.map((h) => ({ id: h.id, severity: h.severity, icon: h.icon, text: h.text })),
    blocks: buildBlocks(obs, enriched),
    runway: buildRunwayPanel(enriched, opts.selectedRunway),
    decoded: decodeTokens(obs.raw, obs.diagnostics),
    attribution: ATTRIBUTION,
    disclaimer: DISCLAIMER,
  };
}
