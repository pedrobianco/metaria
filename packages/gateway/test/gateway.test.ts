/** SDD-09 — orquestração da cadeia: CA-GW-1..5, RF-GW-4/7/8, RNF-GW-6/9. */

import { describe, expect, it } from 'vitest';
import { createGateway } from '../src/gateway.ts';
import type { L2Cache } from '../src/cache-l2.ts';
import { AllProvidersUnavailableError, type RawReport, type WeatherProvider } from '../src/types.ts';

const RAW = 'METAR SBKP 060300Z 11010KT 9999 -RA BKN015 OVC030 16/15 Q1017';

function fakeProvider(id: string, behavior: (icao: string) => Promise<RawReport>, calls: string[]): WeatherProvider {
  return {
    id,
    supports: () => true,
    fetchLatest: async (icao) => {
      calls.push(id);
      return behavior(icao);
    },
  };
}

function reportFrom(provider: string): RawReport {
  return { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider, fromCache: false, ageMinutes: 0 };
}

function memoryL2(): L2Cache {
  const store = new Map<string, RawReport>();
  return {
    async get(icao) {
      return store.get(icao);
    },
    async set(icao, report) {
      store.set(icao, report);
    },
  };
}

describe('SDD-09 — cadeia de provedores', () => {
  it('CA-GW-1: provedor primário falha, cai pro secundário sem erro visível', async () => {
    const calls: string[] = [];
    const primary = fakeProvider('awc', async () => { throw new Error('awc: HTTP 500'); }, calls);
    const secondary = fakeProvider('tgftp', async () => reportFrom('tgftp'), calls);
    const gateway = createGateway({ providers: [primary, secondary], l2Cache: memoryL2() });

    const result = await gateway.getReport('KJFK');
    expect(result.report.provider).toBe('tgftp');
    // HTTP 500 é retryable (RNF-GW-8) — awc é tentado duas vezes antes de cair pro secundário.
    expect(calls).toEqual(['awc', 'awc', 'tgftp']);
  });

  it('CA-GW-2: todos falham, cache L2 povoado — volta fromCache com ageMinutes correto', async () => {
    const l2 = memoryL2();
    const oldReport = { ...reportFrom('awc'), receivedAtUtc: new Date(Date.now() - 30 * 60_000).toISOString() };
    await l2.set('SBKP', oldReport);

    const failing = fakeProvider('awc', async () => { throw new Error('awc: HTTP 500'); }, []);
    const gateway = createGateway({ providers: [failing], l2Cache: l2 });

    const result = await gateway.getReport('SBKP');
    expect(result.report.fromCache).toBe(true);
    expect(result.report.ageMinutes).toBeGreaterThanOrEqual(29);
    expect(result.report.ageMinutes).toBeLessThan(31);
  });

  it('RF-GW-8: sem cache L2, todos falhando lança AllProvidersUnavailableError', async () => {
    const failing = fakeProvider('awc', async () => { throw new Error('awc: HTTP 500'); }, []);
    const gateway = createGateway({ providers: [failing], l2Cache: memoryL2() });
    await expect(gateway.getReport('SBKP')).rejects.toBeInstanceOf(AllProvidersUnavailableError);
  });

  it('CA-GW-3 / RNF-GW-6: 100 chamadas simultâneas ao mesmo ICAO fazem uma única requisição', async () => {
    const calls: string[] = [];
    let resolveFetch: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { resolveFetch = resolve; });
    const provider = fakeProvider('awc', async () => { await gate; return reportFrom('awc'); }, calls);
    const gateway = createGateway({ providers: [provider], l2Cache: memoryL2() });

    const requests = Array.from({ length: 100 }, () => gateway.getReport('SBKP'));
    resolveFetch!();
    const results = await Promise.all(requests);

    expect(calls).toHaveLength(1);
    expect(results.every((r) => r.report.provider === 'awc')).toBe(true);
  });

  it('CA-GW-4: circuito aberto não emite requisição de rede', async () => {
    const calls: string[] = [];
    const provider = fakeProvider('awc', async () => { throw new Error('awc: HTTP 500'); }, calls);
    let now = 0;
    const gateway = createGateway({ providers: [provider], l2Cache: memoryL2(), now: () => now, random: () => 0 });

    for (let i = 0; i < 5; i += 1) {
      now += 1000;
      await gateway.getReport(`ZZZ${i}`).catch(() => undefined);
    }
    calls.length = 0; // só nos importa a partir daqui
    await gateway.getReport('SBKP').catch(() => undefined);
    expect(calls).toHaveLength(0);
  });

  it('RF-GW-4: ICAO brasileiro tenta redemet primeiro; os demais, awc primeiro', async () => {
    const calls: string[] = [];
    const awc = fakeProvider('awc', async () => reportFrom('awc'), calls);
    const redemet = fakeProvider('redemet', async () => reportFrom('redemet'), calls);
    const gateway = createGateway({ providers: [awc, redemet], l2Cache: memoryL2() });

    await gateway.getReport('SBKP');
    expect(calls[0]).toBe('redemet');

    calls.length = 0;
    await gateway.getReport('KJFK');
    expect(calls[0]).toBe('awc');
  });

  it('RNF-GW-9 / RF-IPC-10: sem rede, vai direto ao cache L2 sem tentar os provedores', async () => {
    const calls: string[] = [];
    const provider = fakeProvider('awc', async () => reportFrom('awc'), calls);
    const l2 = memoryL2();
    await l2.set('SBKP', reportFrom('awc'));

    const gateway = createGateway({ providers: [provider], l2Cache: l2, isOnline: async () => false });
    const result = await gateway.getReport('SBKP');

    expect(calls).toHaveLength(0);
    expect(result.offline).toBe(true);
    expect(result.report.fromCache).toBe(true);
  });

  it('RNF-GW-8: não repete em erro 4xx', async () => {
    const calls: string[] = [];
    const provider = fakeProvider('awc', async () => { throw new Error('awc: HTTP 404'); }, calls);
    const gateway = createGateway({ providers: [provider], l2Cache: memoryL2(), random: () => 0 });
    await gateway.getReport('SBKP').catch(() => undefined);
    expect(calls).toHaveLength(1); // sem retry
  });

  it('RNF-GW-8: repete uma vez em erro 5xx, com sucesso na segunda', async () => {
    const calls: string[] = [];
    let attempt = 0;
    const provider = fakeProvider(
      'awc',
      async () => {
        attempt += 1;
        if (attempt === 1) throw new Error('awc: HTTP 503');
        return reportFrom('awc');
      },
      calls,
    );
    const gateway = createGateway({ providers: [provider], l2Cache: memoryL2(), random: () => 0 });
    const result = await gateway.getReport('SBKP');
    expect(calls).toHaveLength(2);
    expect(result.report.provider).toBe('awc');
  });
});
