/** SDD-04 §Tempo presente — RF-RDR-17 a RF-RDR-23. ICA 3.2.8 e Tabela 4678. */

import type { GroupReader } from '../reader.ts';
import type { Descriptor, Intensity, Phenomenon, WeatherGroup } from '../types.ts';

export const DESCRIPTORS: readonly Descriptor[] = ['MI', 'BC', 'PR', 'DR', 'BL', 'SH', 'TS', 'FZ'];

export const PHENOMENA: readonly Phenomenon[] = [
  'DZ', 'RA', 'SN', 'SG', 'IC', 'PL', 'GR', 'GS', 'UP',
  'BR', 'FG', 'FU', 'VA', 'DU', 'SA', 'HZ', 'PY',
  'PO', 'SQ', 'FC', 'SS', 'DS',
];

const WX_RE = new RegExp(
  `^(-|\\+|VC)?(${DESCRIPTORS.join('|')})?((?:${PHENOMENA.join('|')})*)$`,
);

const UNKNOWN_WX = '//';

function intensityOf(prefix: string | undefined): Intensity | undefined {
  if (prefix === '-') return 'LIGHT';
  if (prefix === '+') return 'HEAVY';
  if (prefix === 'VC') return undefined; // ICA 3.2.8.7 — VC não leva intensidade
  return 'MODERATE';
}

/**
 * Converte um token de tempo presente em grupo estruturado.
 * Devolve `undefined` quando o token não é um grupo w'w' válido.
 */
export function parseWeatherToken(raw: string, recent = false): WeatherGroup | undefined {
  if (raw === UNKNOWN_WX) {
    return { raw, proximity: false, phenomena: [], recent, unknown: true };
  }
  if (raw.length < 2) return undefined;

  const m = WX_RE.exec(raw);
  if (m === null) return undefined;

  const [, prefix, descriptor, phenomenaRaw = ''] = m;

  // Precisa de descritor ou de ao menos um fenômeno (RF-RDR-17)
  if (descriptor === undefined && phenomenaRaw.length === 0) return undefined;

  const phenomena: Phenomenon[] = [];
  for (let i = 0; i + 1 < phenomenaRaw.length + 1; i += 2) {
    const pair = phenomenaRaw.slice(i, i + 2);
    if (pair.length === 2) phenomena.push(pair as Phenomenon);
  }

  // RF-RDR-22 — o grupo RE não carrega indicador de intensidade
  const intensity = recent ? undefined : intensityOf(prefix);

  return {
    raw,
    proximity: prefix === 'VC',
    phenomena,
    recent,
    ...(intensity !== undefined ? { intensity } : {}),
    ...(descriptor !== undefined ? { descriptor: descriptor as Descriptor } : {}),
  };
}

export const weatherReader: GroupReader = {
  id: 'weather',
  repeatable: true,
  maxOccurrences: 3, // ICA 3.2.8.1
  matches: (c) => parseWeatherToken(c.peekValue()) !== undefined,
  read: (c, ctx) => {
    const token = c.next();
    const group = parseWeatherToken(token?.value ?? '');
    if (group !== undefined) ctx.obs.weather.push(group);
  },
};

export const recentWeatherReader: GroupReader = {
  id: 'recentWeather',
  repeatable: true,
  maxOccurrences: 3, // ICA 3.2.13.2
  matches: (c) => {
    const v = c.peekValue();
    return v.startsWith('RE') && parseWeatherToken(v.slice(2), true) !== undefined;
  },
  read: (c, ctx) => {
    const token = c.next();
    const value = token?.value ?? '';
    const group = parseWeatherToken(value.slice(2), true);
    if (group !== undefined) {
      ctx.obs.supplementary.recentWeather.push({ ...group, raw: value });
    }
  },
};
