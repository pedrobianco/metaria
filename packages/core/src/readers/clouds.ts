/** SDD-04 §Nuvens — RF-RDR-24 a RF-RDR-27. ICA 3.2.9. */

import type { GroupReader } from '../reader.ts';
import {
  OKTAS,
  UNKNOWN,
  type CloudAmount,
  type CloudInterpretation,
  type CloudLayer,
  type Maybe,
} from '../types.ts';

const CLOUD_RE = /^(FEW|SCT|BKN|OVC|\/{3})(\d{3}|\/{3})(CB|TCU|\/{3})?$/;
const VV_RE = /^VV(\d{3}|\/{3})$/;
const NO_CLOUD_RE = /^(NSC|NCD|SKC|CLR)$/;

function heightOf(raw: string): Maybe<number> {
  return raw.includes('/') ? UNKNOWN : Number(raw) * 100;
}

export const cloudReader: GroupReader = {
  id: 'cloud',
  repeatable: true,
  // 3 camadas + grupos adicionais de CB/TCU (ICA 3.2.9.1.3)
  maxOccurrences: 6,
  matches: (c) => CLOUD_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = CLOUD_RE.exec(token?.value ?? '');
    if (m === null) return;

    const [, amountRaw = '', heightRaw = '', typeRaw] = m;
    const amount: CloudAmount = amountRaw.includes('/') ? 'UNKNOWN' : (amountRaw as CloudAmount);

    const layer: CloudLayer = {
      amount,
      baseFt: heightOf(heightRaw),
      ...(amount !== 'UNKNOWN' ? { oktas: OKTAS[amount] } : {}),
      ...(typeRaw !== undefined
        ? { type: typeRaw.includes('/') ? ('UNKNOWN' as const) : (typeRaw as 'CB' | 'TCU') }
        : {}),
    };

    ctx.obs.clouds.push(layer);
  },
};

export const verticalVisibilityReader: GroupReader = {
  id: 'verticalVisibility',
  repeatable: false,
  matches: (c) => VV_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = VV_RE.exec(token?.value ?? '');
    if (m === null) return;
    ctx.obs.verticalVisibilityFt = heightOf(m[1] ?? '');
  },
};

export const noCloudReader: GroupReader = {
  id: 'noCloud',
  repeatable: false,
  matches: (c) => NO_CLOUD_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    // CAVOK já definiu a interpretação; não sobrescrever (ICA 3.2.10)
    if (ctx.obs.cloudInterpretation === undefined && token !== undefined) {
      ctx.obs.cloudInterpretation = token.value as CloudInterpretation;
    }
  },
};
