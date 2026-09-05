/** SDD-04 §Vento — RF-RDR-8, RF-RDR-9. ICA 3.2.5. */

import type { GroupReader } from '../reader.ts';
import { UNKNOWN, type Maybe, type SpeedUnit, type Wind } from '../types.ts';

const WIND_RE =
  /^(\d{3}|VRB|\/{3})(P?\d{2,3}|\/{2})(?:G(P?\d{2,3}))?(KT|MPS|KMH)$/;

const VARIATION_RE = /^(\d{3})V(\d{3})$/;

function numberOrUnknown(raw: string): Maybe<number> {
  if (raw.includes('/')) return UNKNOWN;
  return Number(raw.startsWith('P') ? raw.slice(1) : raw);
}

export const windReader: GroupReader = {
  id: 'wind',
  repeatable: false,
  matches: (c) => WIND_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = WIND_RE.exec(token?.value ?? '');
    if (m === null) return;

    const [, dirRaw = '', speedRaw = '', gustRaw, unitRaw = 'KT'] = m;

    const variable = dirRaw === 'VRB';
    const direction: Maybe<number> = variable ? undefined : numberOrUnknown(dirRaw);
    const speed = numberOrUnknown(speedRaw);

    const calm = direction === 0 && speed === 0;

    const wind: Wind = {
      direction,
      variable,
      calm,
      speed,
      unit: unitRaw as SpeedUnit,
      source: 'PARSED',
      // RF-RDR-8 — P99 significa "100 kt ou mais" (ICA 3.2.5.6)
      ...(speedRaw.startsWith('P') ? { speedQualifier: 'ABOVE' as const } : {}),
      ...(gustRaw !== undefined ? { gust: Number(gustRaw.replace('P', '')) } : {}),
      ...(gustRaw?.startsWith('P') === true ? { gustQualifier: 'ABOVE' as const } : {}),
    };

    ctx.obs.wind = wind;
  },
};

export const windVariationReader: GroupReader = {
  id: 'windVariation',
  repeatable: false,
  // Só faz sentido logo após um grupo de vento (ICA 3.2.5.3)
  matches: (c, ctx) => ctx.obs.wind !== undefined && VARIATION_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = VARIATION_RE.exec(token?.value ?? '');
    if (m === null || ctx.obs.wind === undefined) return;
    ctx.obs.wind.variation = { from: Number(m[1]), to: Number(m[2]) };
  },
};
