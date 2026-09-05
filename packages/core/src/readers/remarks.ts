/** SDD-04 §Remarks — RF-RDR-37. ICA 3.2.15. */

import type { GroupReader } from '../reader.ts';

export const remarksReader: GroupReader = {
  id: 'remarks',
  repeatable: false,
  matches: (c) => c.peekValue() === 'RMK',
  read: (c, ctx) => {
    c.next(); // RMK
    // RF-ENG-10 — consome tudo o que resta, sem interpretar
    const rest = c.rest().map((t) => t.value);
    c.seek(c.tokens.length);
    ctx.obs.remarks = { raw: rest.join(' ') };
  },
};
