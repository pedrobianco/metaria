/** SDD-04 §Suplementares — RF-RDR-30 a RF-RDR-32. ICA 3.2.13. */

import type { GroupReader } from '../reader.ts';
import { UNKNOWN, type Maybe } from '../types.ts';

const WS_RUNWAY_RE = /^(?:R|RWY)?(\d{2}[LCR]?)$/;
const SEA_RE = /^W(M?\d{2}|\/{2})\/(?:S(\d|\/)|H(\d{1,3}))$/;
const RUNWAY_STATE_RE = /^R(\d{2}[LCR]?)\/(SNOCLO|CLRD(?:\/\/|\d{2})|[\d\/]{6})$/;
const RUNWAY_STATE_ALL_RE = /^R\/SNOCLO$/;

function seaTemperature(raw: string): Maybe<number> {
  if (raw.includes('/')) return UNKNOWN;
  const negative = raw.startsWith('M');
  const magnitude = Number(negative ? raw.slice(1) : raw);
  return negative ? -magnitude : magnitude;
}

export const windShearReader: GroupReader = {
  id: 'windShear',
  repeatable: true,
  maxOccurrences: 4,
  matches: (c) => {
    if (c.peekValue() !== 'WS') return false;
    // RF-RDR-30 — `WS ALL RWY` são três tokens
    if (c.peekValue(1) === 'ALL' && c.peekValue(2) === 'RWY') return true;
    return WS_RUNWAY_RE.test(c.peekValue(1));
  },
  read: (c, ctx) => {
    const shear = ctx.obs.supplementary.windShear ?? { allRunways: false, runways: [] };

    if (c.peekValue(1) === 'ALL' && c.peekValue(2) === 'RWY') {
      c.consume(3);
      shear.allRunways = true;
    } else {
      c.next();
      const runwayToken = c.next();
      const m = WS_RUNWAY_RE.exec(runwayToken?.value ?? '');
      if (m?.[1] !== undefined) shear.runways.push(m[1]);
    }

    ctx.obs.supplementary.windShear = shear;
  },
};

export const seaReader: GroupReader = {
  id: 'sea',
  repeatable: false,
  matches: (c) => SEA_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = SEA_RE.exec(token?.value ?? '');
    if (m === null) return;

    const [, tempRaw = '', stateRaw, waveRaw] = m;

    ctx.obs.supplementary.sea = {
      temperatureC: seaTemperature(tempRaw),
      ...(stateRaw !== undefined
        ? { state: stateRaw === '/' ? UNKNOWN : Number(stateRaw) }
        : {}),
      ...(waveRaw !== undefined ? { waveHeightDm: Number(waveRaw) } : {}),
    };
  },
};

export const runwayStateReader: GroupReader = {
  id: 'runwayState',
  repeatable: true,
  maxOccurrences: 4,
  matches: (c) => {
    const v = c.peekValue();
    return RUNWAY_STATE_RE.test(v) || RUNWAY_STATE_ALL_RE.test(v) || v === 'SNOCLO';
  },
  read: (c, ctx) => {
    const token = c.next();
    const value = token?.value ?? '';

    if (value === 'SNOCLO' || RUNWAY_STATE_ALL_RE.test(value)) {
      ctx.obs.supplementary.runwayState.push({ runway: 'ALL', raw: value, snoclo: true });
      return;
    }

    const m = RUNWAY_STATE_RE.exec(value);
    if (m === null) return;

    const [, runway = '', payload = ''] = m;
    ctx.obs.supplementary.runwayState.push({
      runway,
      raw: value,
      ...(payload === 'SNOCLO' ? { snoclo: true } : {}),
      ...(payload.startsWith('CLRD') ? { cleared: true } : {}),
    });
  },
};
