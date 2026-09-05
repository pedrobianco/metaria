/** SDD-04 §Temperatura e pressão — RF-RDR-28, RF-RDR-29. ICA 3.2.11 e 3.2.12. */

import type { GroupReader } from '../reader.ts';
import { warn } from '../reader.ts';
import { UNKNOWN, type Maybe, type Pressure } from '../types.ts';

const TEMP_RE = /^(M?\d{2}|\/{2})\/(M?\d{2}|\/{2})$/;
const PRESSURE_RE = /^([QA])(\d{4}|\/{4})$/;

function temperatureOf(raw: string): Maybe<number> {
  if (raw.includes('/')) return UNKNOWN;
  const negative = raw.startsWith('M');
  const magnitude = Number(negative ? raw.slice(1) : raw);
  // RF-RDR-28 — M00 vira 0, nunca -0: `JSON.stringify(-0) === "0"` quebraria
  // a igualdade estrutural exigida por CA-MOD-1. O fato vai para diagnostics.
  if (magnitude === 0) return 0;
  return negative ? -magnitude : magnitude;
}

export const temperatureReader: GroupReader = {
  id: 'temperatureDewPoint',
  repeatable: false,
  matches: (c) => TEMP_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = TEMP_RE.exec(token?.value ?? '');
    if (m === null) return;

    const tempRaw = m[1] ?? '';
    const dewRaw = m[2] ?? '';

    ctx.obs.temperatureC = temperatureOf(tempRaw);
    ctx.obs.dewPointC = temperatureOf(dewRaw);

    // RF-RDR-28 — M00 denota valor abaixo de zero arredondado (ICA 3.2.11.4).
    // `-0` não sobrevive ao JSON, então o fato vai para os diagnósticos.
    if (tempRaw === 'M00') {
      warn(
        ctx,
        'W_TEMP_NEGATIVE_ZERO',
        'Temperatura codificada como M00: valor abaixo de zero arredondado (a norma cita -0,5 °C).',
        token?.value,
      );
    }
    if (dewRaw === 'M00') {
      warn(
        ctx,
        'W_TEMP_NEGATIVE_ZERO',
        'Ponto de orvalho codificado como M00: valor abaixo de zero arredondado.',
        token?.value,
      );
    }
  },
};

export const pressureReader: GroupReader = {
  id: 'pressure',
  repeatable: true,
  // Alguns informes trazem Q e A no mesmo boletim
  maxOccurrences: 2,
  matches: (c) => PRESSURE_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const token = c.next();
    const m = PRESSURE_RE.exec(token?.value ?? '');
    if (m === null || token === undefined) return;

    const [, kind = 'Q', digits = ''] = m;
    const unknown = digits.includes('/');

    const pressure: Pressure = {
      // A2991 = 29,91 inHg — truncado na origem (ICA 3.2.12)
      value: unknown ? UNKNOWN : kind === 'A' ? Number(digits) / 100 : Number(digits),
      unit: kind === 'A' ? 'inHg' : 'hPa',
      asCoded: token.value,
    };

    // O primeiro grupo lido prevalece; o segundo é registrado como alternativo
    if (ctx.obs.pressure === undefined) ctx.obs.pressure = pressure;
  },
};
