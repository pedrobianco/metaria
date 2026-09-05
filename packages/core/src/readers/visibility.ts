/** SDD-04 §Visibilidade — RF-RDR-10 a RF-RDR-14. ICA 3.2.6 e 3.2.10. */

import type { GroupReader } from '../reader.ts';
import { UNKNOWN, type Cardinal, type Visibility } from '../types.ts';

const METRIC_RE = /^(\d{4})(NDV)?$/;
const UNKNOWN_RE = /^\/{4}$/;
/** Parte inteira de uma visibilidade em milhas, quando a fração vem depois. */
const SM_INTEGER_RE = /^([MP])?(\d{1,2})$/;
const SM_FRACTION_RE = /^(\d{1,2})\/(\d{1,2})SM$/;
const SM_SINGLE_RE = /^([MP])?(\d{1,3})(?:\/(\d{1,2}))?SM$/;
const MIN_VIS_RE = /^(\d{4})(N|NE|E|SE|S|SW|W|NW)$/;

function qualifierOf(prefix: string | undefined): Visibility['qualifier'] {
  if (prefix === 'M') return 'LESS_THAN';
  if (prefix === 'P') return 'GREATER_OR_EQUAL';
  return undefined;
}

/** `10SM`, `1/2SM`, `M1/4SM` — ou `1` + `1/2SM` em dois tokens. */
function matchesStatuteMiles(c: {
  peekValue: (o?: number) => string;
}): 'single' | 'compound' | false {
  if (SM_INTEGER_RE.test(c.peekValue()) && SM_FRACTION_RE.test(c.peekValue(1))) return 'compound';
  if (SM_SINGLE_RE.test(c.peekValue())) return 'single';
  return false;
}

export const cavokReader: GroupReader = {
  id: 'cavok',
  repeatable: false,
  matches: (c) => c.peekValue() === 'CAVOK',
  read: (c, ctx) => {
    c.next();
    // RF-MOD-3 — CAVOK preenche visibilidade, nuvens e tempo, com proveniência
    ctx.obs.cavok = true;
    ctx.obs.visibility = {
      value: 10000,
      unit: 'M',
      qualifier: 'GREATER_OR_EQUAL',
      source: 'CAVOK',
    };
    ctx.obs.cloudInterpretation = 'CAVOK';
  },
};

export const visibilityReader: GroupReader = {
  id: 'visibility',
  repeatable: false,
  matches: (c, ctx) => {
    if (ctx.obs.visibility !== undefined) return false;
    const v = c.peekValue();
    if (UNKNOWN_RE.test(v) || METRIC_RE.test(v)) return true;
    return matchesStatuteMiles(c) !== false;
  },
  read: (c, ctx) => {
    const v = c.peekValue();

    if (UNKNOWN_RE.test(v)) {
      c.next();
      ctx.obs.visibility = { value: UNKNOWN, unit: 'M', source: 'PARSED' };
      return;
    }

    const metric = METRIC_RE.exec(v);
    if (metric !== null) {
      c.next();
      const raw = Number(metric[1]);
      // 9999 significa "10 km ou mais" (ICA 3.2.6.3 d)
      const isMax = raw === 9999;
      ctx.obs.visibility = {
        value: isMax ? 10000 : raw,
        unit: 'M',
        source: 'PARSED',
        ...(isMax ? { qualifier: 'GREATER_OR_EQUAL' as const } : {}),
        ...(metric[2] === 'NDV' ? { directionalVariation: 'NDV' as const } : {}),
      };
      return;
    }

    const kind = matchesStatuteMiles(c);

    // RF-RDR-13 — `1 1/2SM` chega como dois tokens
    if (kind === 'compound') {
      const whole = SM_INTEGER_RE.exec(c.peekValue());
      const frac = SM_FRACTION_RE.exec(c.peekValue(1));
      if (whole !== null && frac !== null) {
        c.consume(2);
        const value = Number(whole[2]) + Number(frac[1]) / Number(frac[2]);
        const qualifier = qualifierOf(whole[1]);
        ctx.obs.visibility = {
          value,
          unit: 'SM',
          source: 'PARSED',
          ...(qualifier !== undefined ? { qualifier } : {}),
        };
        return;
      }
    }

    const single = SM_SINGLE_RE.exec(v);
    if (single !== null) {
      c.next();
      const numerator = Number(single[2]);
      const denominator = single[3] === undefined ? 1 : Number(single[3]);
      const qualifier = qualifierOf(single[1]);
      ctx.obs.visibility = {
        value: denominator === 0 ? numerator : numerator / denominator,
        unit: 'SM',
        source: 'PARSED',
        ...(qualifier !== undefined ? { qualifier } : {}),
      };
    }
  },
};

export const minimumVisibilityReader: GroupReader = {
  id: 'minimumVisibility',
  repeatable: false,
  matches: (c, ctx) => ctx.obs.visibility !== undefined && MIN_VIS_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = MIN_VIS_RE.exec(token?.value ?? '');
    if (m === null || ctx.obs.visibility === undefined) return;
    ctx.obs.visibility.minimum = {
      value: Number(m[1]),
      direction: m[2] as Cardinal,
    };
  },
};
