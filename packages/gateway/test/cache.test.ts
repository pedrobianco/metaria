import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createL1Cache } from '../src/cache-l1.ts';
import { createL2Cache } from '../src/cache-l2.ts';
import type { RawReport } from '../src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_L2_PATH = path.join(__dirname, '__tmp_l2_cache.json');

const REPORT: RawReport = {
  icao: 'SBKP',
  raw: 'METAR SBKP 060300Z 11010KT 9999 -RA BKN015 OVC030 16/15 Q1017',
  receivedAtUtc: '2026-09-06T03:00:00.000Z',
  provider: 'awc',
  fromCache: false,
  ageMinutes: 0,
};

describe('SDD-09 — cache L1 (RNF-GW-1)', () => {
  it('devolve o valor dentro do TTL e expira depois', () => {
    let now = 0;
    const cache = createL1Cache(() => now);
    cache.set('SBKP', REPORT, 60_000);
    expect(cache.get('SBKP')).toEqual(REPORT);
    now = 61_000;
    expect(cache.get('SBKP')).toBeUndefined();
  });
});

describe('SDD-09 — cache L2 (RNF-GW-2, RNF-IPC-8)', () => {
  afterEach(async () => {
    if (existsSync(TMP_L2_PATH)) await rm(TMP_L2_PATH);
  });

  it('persiste em disco e sobrevive a uma nova instância', async () => {
    const now = new Date(REPORT.receivedAtUtc).getTime();
    const cache = createL2Cache(TMP_L2_PATH, undefined, () => now);
    await cache.set('SBKP', REPORT);
    expect(existsSync(TMP_L2_PATH)).toBe(true);

    const reopened = createL2Cache(TMP_L2_PATH, undefined, () => now);
    const hit = await reopened.get('SBKP');
    expect(hit).toEqual(REPORT);
  });

  it('expira depois do TTL', async () => {
    let now = new Date(REPORT.receivedAtUtc).getTime();
    const cache = createL2Cache(TMP_L2_PATH, 6 * 60 * 60 * 1000, () => now);
    await cache.set('SBKP', REPORT);
    now += 6 * 60 * 60 * 1000 + 1;
    expect(await cache.get('SBKP')).toBeUndefined();
  });

  it('sem entrada, devolve undefined em vez de lançar', async () => {
    const cache = createL2Cache(TMP_L2_PATH);
    expect(await cache.get('ZZZZ')).toBeUndefined();
  });
});
