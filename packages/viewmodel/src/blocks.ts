/** SDD-11 (RF-VM-1..4) — monta os blocos, na ordem fixa; bloco sem dado não aparece. */

import { isPresent, isUnknown, type Descriptor, type NormalizedObservation, type Phenomenon } from '@metar/core';
import type { EnrichedObservation } from '@metar/core';
import type { Block } from './types.ts';

const DESCRIPTOR_LABEL: Record<Descriptor, string> = {
  MI: 'rasteiro',
  BC: 'em bancos',
  PR: 'parcial',
  DR: 'levantada pelo vento baixo',
  BL: 'soprada pelo vento',
  SH: 'pancada de',
  TS: 'trovoada com',
  FZ: 'congelante',
};

const PHENOMENON_LABEL: Record<Phenomenon, string> = {
  DZ: 'garoa',
  RA: 'chuva',
  SN: 'neve',
  SG: 'grãos de neve',
  IC: 'cristais de gelo',
  PL: 'pelotas de gelo',
  GR: 'granizo',
  GS: 'granizo miúdo',
  UP: 'precipitação não identificada',
  BR: 'névoa úmida',
  FG: 'nevoeiro',
  FU: 'fumaça',
  VA: 'cinza vulcânica',
  DU: 'poeira',
  SA: 'areia',
  HZ: 'névoa seca',
  PY: 'spray',
  PO: 'redemoinho de poeira',
  SQ: 'rajada/linha de instabilidade',
  FC: 'nuvem funil/tornado',
  SS: 'tempestade de areia',
  DS: 'tempestade de poeira',
};

const INTENSITY_LABEL = { LIGHT: 'fraca', MODERATE: '', HEAVY: 'forte' } as const;

function describeWeatherGroup(g: NormalizedObservation['weather'][number]): string {
  if (g.unknown === true) return 'tempo presente não identificado (sensor)';
  const parts: string[] = [];
  if (g.proximity) parts.push('na vizinhança');
  if (g.descriptor !== undefined) parts.push(DESCRIPTOR_LABEL[g.descriptor]);
  parts.push(...g.phenomena.map((p) => PHENOMENON_LABEL[p]));
  const intensity = g.intensity !== undefined ? INTENSITY_LABEL[g.intensity] : '';
  const text = [intensity, ...parts].filter((s) => s.length > 0).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cloudLabel(l: NormalizedObservation['clouds'][number]): string {
  const amount = { FEW: 'poucas nuvens', SCT: 'nuvens esparsas', BKN: 'nublado', OVC: 'encoberto', UNKNOWN: 'quantidade não determinada' }[l.amount];
  const base = isUnknown(l.baseFt) ? 'altura da base não determinada' : isPresent(l.baseFt) ? `base a ${l.baseFt} ft` : '';
  const type = l.type === 'CB' ? ' — cumulonimbus' : l.type === 'TCU' ? ' — torre de cumulus' : '';
  return [amount, base].filter((s) => s.length > 0).join(', ') + type;
}

function windText(w: NormalizedObservation['wind']): { primary: string; secondary?: string; note?: string } {
  if (w === undefined) return { primary: 'não informado' };
  if (w.calm) return { primary: 'calmaria (00000)' };
  const dir = isUnknown(w.direction) ? 'direção não determinada' : isPresent(w.direction) ? `${w.direction}°` : 'variável';
  const above = w.speedQualifier === 'ABOVE' ? '≥ ' : '';
  const speed = isUnknown(w.speed) ? 'velocidade não determinada' : isPresent(w.speed) ? `${above}${w.speed} ${w.unit.toLowerCase()}` : '';
  const primary = [dir, speed].filter((s) => s.length > 0).join(' / ');
  const secondary = w.gust !== undefined ? `rajada de ${w.gust} ${w.unit.toLowerCase()}` : undefined;
  const note = w.variation !== undefined ? `variando entre ${w.variation.from}° e ${w.variation.to}°` : undefined;
  return { primary, ...(secondary !== undefined ? { secondary } : {}), ...(note !== undefined ? { note } : {}) };
}

export function buildBlocks(obs: NormalizedObservation, e: EnrichedObservation): Block[] {
  const blocks: Block[] = [];

  if (obs.wind !== undefined) {
    const w = windText(obs.wind);
    blocks.push({ id: 'WIND', title: 'Vento', primary: w.primary, ...(w.secondary !== undefined ? { secondary: w.secondary } : {}), ...(w.note !== undefined ? { note: w.note } : {}) });
  }

  if (obs.visibility !== undefined) {
    const v = obs.visibility;
    const primary = isUnknown(v.value)
      ? 'não determinada'
      : isPresent(v.value)
        ? `${v.qualifier === 'GREATER_OR_EQUAL' ? '≥ ' : v.qualifier === 'LESS_THAN' ? '< ' : ''}${v.value} ${v.unit === 'SM' ? 'SM' : 'm'}`
        : 'não informada';
    const secondary =
      e.visibilityMeters !== undefined && v.unit === 'SM' ? `${Math.round(e.visibilityMeters)} m (convertido)` : undefined;
    const note = v.minimum !== undefined ? `mínima de ${v.minimum.value} m a ${v.minimum.direction}` : v.directionalVariation === 'NDV' ? 'estação sem variação direcional' : undefined;
    blocks.push({ id: 'VISIBILITY', title: 'Visibilidade', primary, ...(secondary !== undefined ? { secondary } : {}), ...(note !== undefined ? { note } : {}) });
  }

  if (e.ceiling !== undefined) {
    const primary = `${e.ceiling.baseFt} ft${e.ceiling.fromVerticalVisibility ? ' (a partir da visibilidade vertical)' : ''}`;
    blocks.push({ id: 'CEILING', title: 'Teto', primary, layers: obs.clouds.map(cloudLabel) });
  }

  if (obs.weather.length > 0) {
    blocks.push({ id: 'WEATHER', title: 'Tempo presente', items: obs.weather.map(describeWeatherGroup) });
  }

  if (isPresent(obs.temperatureC)) {
    const primary = `${obs.temperatureC}°C`;
    const secondary = isPresent(obs.dewPointC) ? `ponto de orvalho ${obs.dewPointC}°C` : undefined;
    blocks.push({ id: 'TEMPERATURE', title: 'Temperatura', primary, ...(secondary !== undefined ? { secondary } : {}) });
  }

  if (e.relativeHumidityPct !== undefined) {
    blocks.push({ id: 'HUMIDITY', title: 'Umidade relativa', primary: `~${Math.round(e.relativeHumidityPct)}%`, note: 'aproximado — calculado a partir de temperatura e orvalho arredondados' });
  }

  if (e.pressure !== undefined) {
    const primary = `${Math.round(e.pressure.hPa)} hPa`;
    const secondary =
      e.pressure.convertedFrom === 'hPa' ? `${e.pressure.inHg.toFixed(2)} inHg (convertido)` : `${Math.round(e.pressure.hPa)} hPa (convertido)`;
    blocks.push({ id: 'PRESSURE', title: 'Pressão', primary, secondary });
  }

  const supplementary: string[] = [];
  if (obs.supplementary.windShear !== undefined) {
    supplementary.push(obs.supplementary.windShear.allRunways ? 'cortante em todas as pistas' : `cortante na(s) pista(s) ${obs.supplementary.windShear.runways.join(', ')}`);
  }
  if (obs.supplementary.sea !== undefined) {
    const t = isPresent(obs.supplementary.sea.temperatureC) ? `${obs.supplementary.sea.temperatureC}°C` : 'não determinada';
    supplementary.push(`temperatura do mar ${t}`);
  }
  for (const r of obs.supplementary.runwayState) {
    supplementary.push(r.snoclo === true ? `pista ${r.runway} fechada por neve/gelo (SNOCLO)` : `estado da pista ${r.runway} relatado`);
  }
  if (supplementary.length > 0) blocks.push({ id: 'SUPPLEMENTARY', title: 'Informações suplementares', items: supplementary });

  if (obs.trends.length > 0) {
    const items = obs.trends.map((t) => {
      if (t.kind === 'NOSIG') return 'sem variação significativa prevista (NOSIG)';
      const window = [t.from !== undefined ? `de ${t.from}` : undefined, t.till !== undefined ? `até ${t.till}` : undefined, t.at !== undefined ? `às ${t.at}` : undefined]
        .filter((s): s is string => s !== undefined)
        .join(' ');
      return `${t.kind}${window.length > 0 ? ` ${window}` : ''}`;
    });
    blocks.push({ id: 'TREND', title: 'Tendência', items });
  }

  return blocks;
}
