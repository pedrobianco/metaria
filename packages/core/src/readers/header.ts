/** SDD-04 §Cabeçalho — RF-RDR-1 a RF-RDR-7. */

import type { GroupReader, ParseContext } from '../reader.ts';
import { warn } from '../reader.ts';
import type { ObservedAt } from '../types.ts';

const REPORT_TYPE_RE = /^(METAR|SPECI)$/;
const MODIFIER_RE = /^(COR|AMD|RTD)$/;
const STATION_RE = /^[A-Z][A-Z0-9]{3}$/;
const DATETIME_RE = /^(\d{2})(\d{2})(\d{2})Z$/;

/**
 * Palavras de 4 letras que nunca são indicador de localidade. Sem esta guarda,
 * um informe sem estação faria `AUTO` ou `CAVOK` virarem ICAO.
 */
const RESERVED = new Set([
  'AUTO', 'CAVOK', 'NOSIG', 'TEMPO', 'BECM', 'NSC', 'NCD', 'SKC', 'CLR',
  'NSW', 'SNOCLO', 'RMK', 'BECMG',
]);

export const reportTypeReader: GroupReader = {
  id: 'reportType',
  repeatable: false,
  matches: (c) => REPORT_TYPE_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const t = c.next();
    ctx.obs.reportType = t?.value === 'SPECI' ? 'SPECI' : 'METAR';
  },
};

export const modifierReader: GroupReader = {
  id: 'modifier',
  repeatable: true,
  maxOccurrences: 3,
  matches: (c) => MODIFIER_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const value = c.next()?.value;
    if (value === 'COR' || value === 'RTD') ctx.obs.modifiers.corrected = true;
    if (value === 'AMD') ctx.obs.modifiers.amended = true;
  },
};

export const stationReader: GroupReader = {
  id: 'station',
  repeatable: false,
  matches: (c, ctx) => {
    const v = c.peekValue();
    return ctx.obs.station === undefined && STATION_RE.test(v) && !RESERVED.has(v);
  },
  read: (c, ctx) => {
    const t = c.next();
    if (t !== undefined) ctx.obs.station = { icao: t.value };
  },
};

export const dateTimeReader: GroupReader = {
  id: 'dateTime',
  repeatable: false,
  matches: (c) => DATETIME_RE.test(c.peekValue()),
  read: (c, ctx) => {
    const t = c.next();
    const m = DATETIME_RE.exec(t?.value ?? '');
    if (m === null) return;

    const day = Number(m[1]);
    const hour = Number(m[2]);
    const minute = Number(m[3]);

    if (day < 1 || day > 31 || hour > 23 || minute > 59) {
      warn(ctx, 'W_DATETIME_RANGE', 'Data/hora fora da faixa válida.', t?.value);
    }

    ctx.obs.observedAt = resolveObservedAt(day, hour, minute, ctx);
  },
};

export const nilReader: GroupReader = {
  id: 'nil',
  repeatable: false,
  matches: (c) => c.peekValue() === 'NIL',
  read: (c, ctx) => {
    c.next();
    ctx.obs.modifiers.missing = true;
    // RF-RDR-5 — NIL encerra o corpo; o resto (se houver) vira diagnóstico
    while (c.hasMore()) {
      const t = c.next();
      if (t !== undefined) {
        ctx.diagnostics.unrecognized.push({ token: t.value, index: t.index });
      }
    }
  },
};

export const autoReader: GroupReader = {
  id: 'auto',
  repeatable: false,
  matches: (c) => c.peekValue() === 'AUTO',
  read: (c, ctx) => {
    c.next();
    ctx.obs.modifiers.automated = true;
  },
};

const FIFTEEN_MIN_MS = 15 * 60 * 1000;

/**
 * RF-RDR-7 — o METAR só traz o dia do mês. Reconstrói o instante absoluto
 * testando o mês anterior, o corrente e o seguinte, e escolhendo o candidato
 * mais recente que não esteja no futuro (com 15 min de tolerância de relógio).
 */
export function resolveObservedAt(
  day: number,
  hour: number,
  minute: number,
  ctx: ParseContext,
): ObservedAt {
  const base = { dayOfMonth: day, hourUtc: hour, minuteUtc: minute };

  // O provedor forneceu o instante: nada a inferir.
  if (ctx.observedAtHint !== undefined) {
    return {
      ...base,
      resolvedUtc: ctx.observedAtHint.toISOString(),
      resolutionConfidence: 'EXACT',
    };
  }

  const now = ctx.now;
  const limit = now.getTime() + FIFTEEN_MIN_MS;
  const candidates: number[] = [];

  for (const offset of [-1, 0, 1]) {
    const ms = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, day, hour, minute);
    const d = new Date(ms);
    // Descarta dia inexistente no mês (ex.: 31/02 vira 03/03)
    if (d.getUTCDate() !== day) continue;
    candidates.push(ms);
  }

  if (candidates.length === 0) {
    return { ...base, resolutionConfidence: 'INFERRED' };
  }

  const notFuture = candidates.filter((ms) => ms <= limit);
  const chosen =
    notFuture.length > 0
      ? Math.max(...notFuture)
      : candidates.reduce((a, b) =>
          Math.abs(a - now.getTime()) <= Math.abs(b - now.getTime()) ? a : b,
        );

  return {
    ...base,
    resolvedUtc: new Date(chosen).toISOString(),
    resolutionConfidence: 'INFERRED',
  };
}
