/** SDD-11 (RF-VM-1..4) — monta os blocos, na ordem fixa; bloco sem dado não aparece. */

import { isPresent, isUnknown, type NormalizedObservation } from '@metar/core';
import type { EnrichedObservation } from '@metar/core';
import type { ViewModelStrings } from './strings.ts';
import type { Block } from './types.ts';

function describeWeatherGroup(g: NormalizedObservation['weather'][number], s: ViewModelStrings): string {
  if (g.unknown === true) return s.unidentifiedWeather;
  const parts: string[] = [];
  if (g.proximity) parts.push(s.vicinity);
  if (g.descriptor !== undefined) parts.push(s.descriptors[g.descriptor]);
  parts.push(...g.phenomena.map((p) => s.phenomena[p]));
  const intensity = g.intensity !== undefined ? s.intensity[g.intensity] : '';
  const text = [intensity, ...parts].filter((t) => t.length > 0).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cloudLabel(l: NormalizedObservation['clouds'][number], s: ViewModelStrings): string {
  const amount = s.cloudAmount[l.amount];
  const base = isUnknown(l.baseFt) ? s.cloudBaseUnknown : isPresent(l.baseFt) ? s.cloudBaseAt(l.baseFt) : '';
  const type = l.type === 'CB' ? s.cumulonimbus : l.type === 'TCU' ? s.toweringCumulus : '';
  return [amount, base].filter((t) => t.length > 0).join(', ') + type;
}

function windText(w: NormalizedObservation['wind'], s: ViewModelStrings): { primary: string; secondary?: string; note?: string } {
  if (w === undefined) return { primary: s.windNotReported };
  if (w.calm) return { primary: s.calm };
  const dir = isUnknown(w.direction) ? s.windDirectionUnknown : isPresent(w.direction) ? `${w.direction}°` : s.windVariable;
  const above = w.speedQualifier === 'ABOVE' ? '≥ ' : '';
  const speed = isUnknown(w.speed) ? s.windSpeedUnknown : isPresent(w.speed) ? `${above}${w.speed} ${w.unit.toLowerCase()}` : '';
  const primary = [dir, speed].filter((t) => t.length > 0).join(' / ');
  const secondary = w.gust !== undefined ? s.gustOf(w.gust, w.unit.toLowerCase()) : undefined;
  const note = w.variation !== undefined ? s.varyingBetween(w.variation.from, w.variation.to) : undefined;
  return { primary, ...(secondary !== undefined ? { secondary } : {}), ...(note !== undefined ? { note } : {}) };
}

export function buildBlocks(obs: NormalizedObservation, e: EnrichedObservation, s: ViewModelStrings): Block[] {
  const blocks: Block[] = [];

  if (obs.wind !== undefined) {
    const w = windText(obs.wind, s);
    blocks.push({ id: 'WIND', title: s.blockTitles.wind, primary: w.primary, ...(w.secondary !== undefined ? { secondary: w.secondary } : {}), ...(w.note !== undefined ? { note: w.note } : {}) });
  }

  if (obs.visibility !== undefined) {
    const v = obs.visibility;
    const primary = isUnknown(v.value)
      ? s.visibilityUnknown
      : isPresent(v.value)
        ? `${v.qualifier === 'GREATER_OR_EQUAL' ? '≥ ' : v.qualifier === 'LESS_THAN' ? '< ' : ''}${v.value} ${v.unit === 'SM' ? 'SM' : 'm'}`
        : s.visibilityNotReported;
    const secondary =
      e.visibilityMeters !== undefined && v.unit === 'SM' ? s.convertedMeters(Math.round(e.visibilityMeters)) : undefined;
    const note = v.minimum !== undefined ? s.minimumVisibility(v.minimum.value, v.minimum.direction) : v.directionalVariation === 'NDV' ? s.noDirectionalVariation : undefined;
    blocks.push({ id: 'VISIBILITY', title: s.blockTitles.visibility, primary, ...(secondary !== undefined ? { secondary } : {}), ...(note !== undefined ? { note } : {}) });
  }

  if (e.ceiling !== undefined) {
    const primary = `${e.ceiling.baseFt} ft${e.ceiling.fromVerticalVisibility ? s.ceilingFromVerticalVisibility : ''}`;
    blocks.push({ id: 'CEILING', title: s.blockTitles.ceiling, primary, layers: obs.clouds.map((l) => cloudLabel(l, s)) });
  }

  if (obs.weather.length > 0) {
    blocks.push({ id: 'WEATHER', title: s.blockTitles.weather, items: obs.weather.map((g) => describeWeatherGroup(g, s)) });
  }

  if (isPresent(obs.temperatureC)) {
    const primary = `${obs.temperatureC}°C`;
    const secondary = isPresent(obs.dewPointC) ? s.dewPoint(obs.dewPointC) : undefined;
    blocks.push({ id: 'TEMPERATURE', title: s.blockTitles.temperature, primary, ...(secondary !== undefined ? { secondary } : {}) });
  }

  if (e.relativeHumidityPct !== undefined) {
    blocks.push({ id: 'HUMIDITY', title: s.blockTitles.humidity, primary: `~${Math.round(e.relativeHumidityPct)}%`, note: s.humidityApproximate });
  }

  if (e.pressure !== undefined) {
    const primary = `${Math.round(e.pressure.hPa)} hPa`;
    const secondary =
      e.pressure.convertedFrom === 'hPa' ? s.convertedInHg(e.pressure.inHg.toFixed(2)) : s.convertedHPa(Math.round(e.pressure.hPa));
    blocks.push({ id: 'PRESSURE', title: s.blockTitles.pressure, primary, secondary });
  }

  const supplementary: string[] = [];
  if (obs.supplementary.windShear !== undefined) {
    supplementary.push(obs.supplementary.windShear.allRunways ? s.windShearAllRunways : s.windShearRunways(obs.supplementary.windShear.runways.join(', ')));
  }
  if (obs.supplementary.sea !== undefined) {
    const t = isPresent(obs.supplementary.sea.temperatureC) ? `${obs.supplementary.sea.temperatureC}°C` : s.seaTemperatureUnknown;
    supplementary.push(s.seaTemperature(t));
  }
  for (const r of obs.supplementary.runwayState) {
    supplementary.push(r.snoclo === true ? s.runwayClosedSnow(r.runway) : s.runwayStateReported(r.runway));
  }
  if (supplementary.length > 0) blocks.push({ id: 'SUPPLEMENTARY', title: s.blockTitles.supplementary, items: supplementary });

  if (obs.trends.length > 0) {
    const items = obs.trends.map((t) => {
      if (t.kind === 'NOSIG') return s.nosig;
      const window = [t.from !== undefined ? s.trendFrom(t.from) : undefined, t.till !== undefined ? s.trendUntil(t.till) : undefined, t.at !== undefined ? s.trendAt(t.at) : undefined]
        .filter((x): x is string => x !== undefined)
        .join(' ');
      return `${t.kind}${window.length > 0 ? ` ${window}` : ''}`;
    });
    blocks.push({ id: 'TREND', title: s.blockTitles.trend, items });
  }

  return blocks;
}
