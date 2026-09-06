/** SDD-09 — testes de contrato dos provedores, só com respostas gravadas (RNF-TST-1, CA-GW-5). */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createAwcProvider } from '../src/providers/awc.ts';
import { createRedemetProvider } from '../src/providers/redemet.ts';
import { createTgftpProvider } from '../src/providers/tgftp.ts';
import { AirportNotFoundError, AllProvidersUnavailableError, NoReportAvailableError } from '../src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(__dirname, '../../../fixtures/providers');

function fixtureFetch(body: string, init: ResponseInit = { status: 200 }): typeof fetch {
  return (async () => new Response(body, init)) as unknown as typeof fetch;
}

describe('SDD-09 — erros distintos (RF-GW-7)', () => {
  it('AirportNotFound, NoReportAvailable e AllProvidersUnavailable nunca se confundem', () => {
    const notFound = new AirportNotFoundError('ZZZZ');
    const noReport = new NoReportAvailableError('SBKP');
    const allDown = new AllProvidersUnavailableError('SBKP', []);
    const names = new Set([notFound.name, noReport.name, allDown.name]);
    expect(names.size).toBe(3);
    expect(notFound).not.toBeInstanceOf(NoReportAvailableError);
    expect(noReport).not.toBeInstanceOf(AllProvidersUnavailableError);
  });
});

describe('SDD-09 — cabeçalhos e prazos (RNF-GW-5, RNF-GW-7)', () => {
  it('RNF-GW-7: toda chamada envia um User-Agent identificável', async () => {
    let sentHeaders: RequestInit['headers'];
    const spyFetch = (async (_url: string, init?: RequestInit) => {
      sentHeaders = init?.headers;
      return new Response('[]');
    }) as unknown as typeof fetch;

    await createAwcProvider(spyFetch).fetchLatest('SBKP', new AbortController().signal).catch(() => undefined);
    const ua = new Headers(sentHeaders).get('User-Agent');
    expect(ua).toBeTruthy();
    expect(ua).toContain('metaria');
  });

  it('RNF-GW-5: abandona o provedor que não responde dentro do prazo', async () => {
    const neverResolves = (async (_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }) as unknown as typeof fetch;

    const provider = createAwcProvider(neverResolves);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);
    await expect(provider.fetchLatest('SBKP', controller.signal)).rejects.toBeDefined();
  });
});

describe('SDD-09 — provedor AWC (RF-GW-1)', () => {
  const body = readFileSync(path.join(FIXTURES, 'awc-sbkp.json'), 'utf8');

  it('RF-GW-5: devolve o rawOb, nunca os campos decodificados', async () => {
    const provider = createAwcProvider(fixtureFetch(body));
    const report = await provider.fetchLatest('SBKP', new AbortController().signal);
    expect(report.raw).toBe('METAR SBKP 060300Z 11010KT 9999 -RA BKN015 OVC030 16/15 Q1017');
    expect(report.provider).toBe('awc');
  });

  it('RF-GW-6: obsTime do provedor vira observedAtUtc', async () => {
    const provider = createAwcProvider(fixtureFetch(body));
    const report = await provider.fetchLatest('SBKP', new AbortController().signal);
    expect(report.observedAtUtc).toBe(new Date(1788663600 * 1000).toISOString());
  });

  it('estação sem informe lança NoReportAvailableError', async () => {
    const provider = createAwcProvider(fixtureFetch('[]'));
    await expect(provider.fetchLatest('ZZZZ', new AbortController().signal)).rejects.toBeInstanceOf(
      NoReportAvailableError,
    );
  });

  it('supports aceita qualquer ICAO', () => {
    expect(createAwcProvider().supports('SBKP')).toBe(true);
    expect(createAwcProvider().supports('KJFK')).toBe(true);
  });
});

describe('SDD-09 — provedor tgftp (RF-GW-3)', () => {
  it('lê a segunda linha do texto puro', async () => {
    const body = readFileSync(path.join(FIXTURES, 'tgftp-sbkp.txt'), 'utf8');
    const provider = createTgftpProvider(fixtureFetch(body));
    const report = await provider.fetchLatest('SBKP', new AbortController().signal);
    expect(report.raw).toBe('SBKP 060300Z 11010KT 9999 -RA BKN015 OVC030 16/15 Q1017');
  });
});

describe('SDD-09 — provedor REDEMET (RF-GW-2)', () => {
  it('sem chave, o provedor não se declara apto — ignorado silenciosamente', () => {
    expect(createRedemetProvider(undefined).supports('SBKP')).toBe(false);
    expect(createRedemetProvider('').supports('SBKP')).toBe(false);
  });

  it('com chave, só se declara apto para prefixos brasileiros', () => {
    const provider = createRedemetProvider('chave-de-teste');
    expect(provider.supports('SBKP')).toBe(true);
    expect(provider.supports('KJFK')).toBe(false);
  });

  it('devolve o METAR bruto da resposta gravada', async () => {
    const body = readFileSync(path.join(FIXTURES, 'redemet-sbkp.json'), 'utf8');
    const provider = createRedemetProvider('chave-de-teste', fixtureFetch(body));
    const report = await provider.fetchLatest('SBKP', new AbortController().signal);
    expect(report.raw).toBe('METAR SBKP 060300Z 11010KT 9999 -RA BKN015 OVC030 16/15 Q1017');
  });
});
