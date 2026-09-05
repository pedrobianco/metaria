/** SDD-04 §Tendência — RF-RDR-33 a RF-RDR-36. ICA 3.2.14. */

import { runReaders } from '../engine.ts';
import type { GroupReader, ParseContext } from '../reader.ts';
import { emptyObservation } from '../reader.ts';
import { TokenCursor, type Token } from '../tokenizer.ts';
import type { Trend, TrendForecast } from '../types.ts';
import { cloudReader, noCloudReader, verticalVisibilityReader } from './clouds.ts';
import { cavokReader, visibilityReader } from './visibility.ts';
import { weatherReader } from './weather.ts';
import { windReader, windVariationReader } from './wind.ts';

const CHANGE_RE = /^(BECMG|TEMPO)$/;
const FROM_RE = /^FM(\d{4})$/;
const TILL_RE = /^TL(\d{4})$/;
const AT_RE = /^AT(\d{4})$/;

/** RF-RDR-36 — subconjunto de leitores aplicável ao trecho previsto. */
const TREND_READERS: readonly GroupReader[] = [
  windReader,
  windVariationReader,
  cavokReader,
  visibilityReader,
  weatherReader,
  cloudReader,
  verticalVisibilityReader,
  noCloudReader,
];

function isBoundary(value: string): boolean {
  return value === 'RMK' || value === 'NOSIG' || CHANGE_RE.test(value);
}

function subParse(tokens: Token[], ctx: ParseContext): TrendForecast {
  const sub: ParseContext = {
    ...ctx,
    obs: emptyObservation(),
  };
  runReaders(TREND_READERS, new TokenCursor(tokens), sub);

  const o = sub.obs;
  return {
    weather: o.weather,
    clouds: o.clouds,
    ...(o.wind !== undefined ? { wind: o.wind } : {}),
    ...(o.visibility !== undefined ? { visibility: o.visibility } : {}),
    ...(o.cavok ? { cavok: true } : {}),
    ...(o.cloudInterpretation === 'NSC' ? { cloudInterpretation: 'NSC' as const } : {}),
    ...(o.verticalVisibilityFt !== undefined
      ? { verticalVisibilityFt: o.verticalVisibilityFt }
      : {}),
  };
}

export const trendReader: GroupReader = {
  id: 'trend',
  repeatable: true,
  maxOccurrences: 4,
  matches: (c) => {
    const v = c.peekValue();
    return v === 'NOSIG' || CHANGE_RE.test(v);
  },
  read: (c, ctx) => {
    const head = c.next();
    const kindRaw = head?.value ?? '';

    if (kindRaw === 'NOSIG') {
      ctx.obs.trends.push({ kind: 'NOSIG' });
      return;
    }

    const kind = kindRaw as 'BECMG' | 'TEMPO';
    let from: string | undefined;
    let till: string | undefined;
    let at: string | undefined;
    let nsw = false;
    const forecastTokens: Token[] = [];

    // RF-RDR-34 — consome até o próximo indicador, RMK, ou o fim
    while (c.hasMore() && !isBoundary(c.peekValue())) {
      const token = c.next();
      if (token === undefined) break;
      const v = token.value;

      const fm = FROM_RE.exec(v);
      const tl = TILL_RE.exec(v);
      const atMatch = AT_RE.exec(v);

      if (fm?.[1] !== undefined) from = fm[1];
      else if (tl?.[1] !== undefined) till = tl[1];
      else if (atMatch?.[1] !== undefined) at = atMatch[1];
      else if (v === 'NSW') nsw = true;
      else forecastTokens.push(token);
    }

    const forecast = forecastTokens.length > 0 ? subParse(forecastTokens, ctx) : undefined;

    const trend: Trend = {
      kind,
      ...(from !== undefined ? { from } : {}),
      ...(till !== undefined ? { till } : {}),
      ...(at !== undefined ? { at } : {}),
      ...(nsw ? { noSignificantWeather: true } : {}),
      ...(forecast !== undefined ? { forecast } : {}),
    };

    ctx.obs.trends.push(trend);
  },
};
