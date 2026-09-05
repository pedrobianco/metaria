/** SDD-04 §RVR — RF-RDR-15, RF-RDR-16. ICA 3.2.7. */

import type { GroupReader } from '../reader.ts';
import type { RvrGroup } from '../types.ts';

const RVR_RE =
  /^R(\d{2}[LCR]?)\/([MP]?\d{3,4})(?:V([MP]?\d{3,4}))?(FT)?([UDN])?$/;

function magnitude(raw: string): number {
  return Number(raw.replace(/^[MP]/, ''));
}

export const rvrReader: GroupReader = {
  id: 'rvr',
  repeatable: true,
  maxOccurrences: 4, // ICA 3.2.7.2
  matches: (c) => RVR_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = RVR_RE.exec(token?.value ?? '');
    if (m === null) return;

    const [, runway = '', valueRaw = '', variableRaw, feet, tendency] = m;

    const qualifier =
      valueRaw.startsWith('P') ? ('ABOVE' as const)
      : valueRaw.startsWith('M') ? ('BELOW' as const)
      : undefined;

    const group: RvrGroup = {
      runway,
      value: magnitude(valueRaw),
      unit: feet === 'FT' ? 'FT' : 'M',
      ...(qualifier !== undefined ? { qualifier } : {}),
      ...(variableRaw !== undefined ? { variableTo: magnitude(variableRaw) } : {}),
      ...(tendency !== undefined ? { tendency: tendency as 'U' | 'D' | 'N' } : {}),
    };

    ctx.obs.rvr.push(group);
  },
};
