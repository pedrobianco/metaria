/** SDD-09 (RNF-GW-1) — cache L1 em memória, TTL 60 s por padrão, alinhado ao max-age do provedor. */

import type { RawReport } from './types.ts';

export interface L1Cache {
  get(icao: string): RawReport | undefined;
  set(icao: string, report: RawReport, ttlMs: number): void;
}

export function createL1Cache(now: () => number = Date.now): L1Cache {
  const entries = new Map<string, { report: RawReport; expiresAt: number }>();

  return {
    get(icao) {
      const entry = entries.get(icao);
      if (entry === undefined) return undefined;
      if (now() >= entry.expiresAt) {
        entries.delete(icao);
        return undefined;
      }
      return entry.report;
    },
    set(icao, report, ttlMs) {
      entries.set(icao, { report, expiresAt: now() + ttlMs });
    },
  };
}
