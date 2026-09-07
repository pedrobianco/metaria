/** SDD-10 — os 6 handlers (menos settings, testado à parte), com gateway mockado (RNF-TST-1). */

import type { Gateway } from '@metar/gateway';
import { setIndexPath } from '@metar/airports';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IpcError, type Settings } from '../src/shared/ipc.ts';
import { createServices } from '../src/main/services.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
// Mesmo motivo de packages/airports/test/resolve.test.ts: índice pequeno e fixo, sem depender
// do índice real (gitignorado, ~30 mil aeroportos) nem da rede (RNF-TST-1).
setIndexPath(path.join(REPO_ROOT, 'fixtures', 'airports', 'test-index.json'));

const RAW = 'METAR SBKP 060300Z 15015G25KT 4000 -RA BKN012 OVC040 24/22 Q1013';
const SETTINGS: Settings = { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15 };

function fakeGateway(behavior: () => ReturnType<Gateway['getReport']>): Gateway {
  return { getReport: behavior } as Gateway;
}

function makeServices(gateway: Gateway, isOnline = async () => true) {
  return createServices({
    gateway,
    isOnline,
    airportIndexGeneratedAt: '2026-09-06T00:00:00.000Z',
    appVersion: '0.1.0-test',
    getSettings: async () => SETTINGS,
  });
}

describe('SDD-10 — services.searchAirports', () => {
  it('resolve um aeroporto real conhecido (SBKP)', async () => {
    const services = makeServices(fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: false, ageMinutes: 0 }, offline: false })));
    const result = await services.searchAirports('SBKP');
    expect(result.results[0]?.icao).toBe('SBKP');
  });

  it('RF-IPC-9: busca de aeroportos funciona 100% offline — nunca toca o gateway', async () => {
    const services = makeServices(
      fakeGateway(async () => {
        throw new Error('busca de aeroporto não deveria tocar o gateway/rede');
      }),
      async () => false,
    );
    const result = await services.searchAirports('SBKP');
    expect(result.results[0]?.icao).toBe('SBKP');
  });
});

describe('SDD-10 — services.getReport', () => {
  it('RF-IPC-1 / CA-IPC-3-like: monta o ViewModel completo no processo principal — o gateway (getReport) já entrega tudo que o renderer precisa', async () => {
    const services = makeServices(fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: false, ageMinutes: 0 }, offline: false })));
    const result = await services.getReport('SBKP');
    expect(result.viewModel.header.icao).toBe('SBKP');
    expect(result.viewModel.header.name).toContain('Viracopos');
    expect(result.meta.provider).toBe('awc');
  });

  it('RF-IPC-6: ICAO inválido nunca chega a chamar o gateway', async () => {
    let called = false;
    const services = makeServices(fakeGateway(async () => { called = true; throw new Error('não deveria chamar'); }));
    await expect(services.getReport('SB')).rejects.toMatchObject({ code: 'INVALID_ICAO' });
    expect(called).toBe(false);
  });

  it('RF-IPC-6: aeroporto inexistente vira AIRPORT_NOT_FOUND', async () => {
    const services = makeServices(fakeGateway(async () => { throw new Error('não deveria chamar'); }));
    await expect(services.getReport('ZZZZ')).rejects.toMatchObject({ code: 'AIRPORT_NOT_FOUND' });
  });

  it('RF-IPC-6: NoReportAvailableError do gateway vira NO_REPORT_AVAILABLE', async () => {
    const { NoReportAvailableError } = await import('@metar/gateway');
    const services = makeServices(fakeGateway(async () => { throw new NoReportAvailableError('SBKP'); }));
    await expect(services.getReport('SBKP')).rejects.toBeInstanceOf(IpcError);
    await expect(services.getReport('SBKP')).rejects.toMatchObject({ code: 'NO_REPORT_AVAILABLE' });
  });

  it('RF-IPC-6 / CA-IPC-4: offline com cache devolve o ViewModel com meta.offline true', async () => {
    const services = makeServices(
      fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: true, ageMinutes: 40 }, offline: true })),
      async () => false,
    );
    const result = await services.getReport('SBKP');
    expect(result.meta.offline).toBe(true);
    expect(result.meta.fromCache).toBe(true);
  });

  it('RF-IPC-6 / CA-IPC-5: offline sem cache vira OFFLINE, não ALL_PROVIDERS_UNAVAILABLE', async () => {
    const { AllProvidersUnavailableError } = await import('@metar/gateway');
    const services = makeServices(
      fakeGateway(async () => { throw new AllProvidersUnavailableError('SBKP', ['offline']); }),
      async () => false,
    );
    await expect(services.getReport('SBKP')).rejects.toMatchObject({ code: 'OFFLINE' });
  });

  it('RF-IPC-6: todos os provedores indisponíveis (online) vira ALL_PROVIDERS_UNAVAILABLE', async () => {
    const { AllProvidersUnavailableError } = await import('@metar/gateway');
    const services = makeServices(fakeGateway(async () => { throw new AllProvidersUnavailableError('SBKP', ['http 500']); }));
    await expect(services.getReport('SBKP')).rejects.toMatchObject({ code: 'ALL_PROVIDERS_UNAVAILABLE' });
  });

  it('erro não reconhecido do gateway atravessa sem ser embrulhado em IpcError', async () => {
    const services = makeServices(fakeGateway(async () => { throw new TypeError('erro inesperado, não mapeado'); }));
    await expect(services.getReport('SBKP')).rejects.toBeInstanceOf(TypeError);
  });

  it('RNF-GEN-7: o idioma das configurações chega ao conteúdo do relatório, não só à casca', async () => {
    const gateway = fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: false, ageMinutes: 0 }, offline: false }));
    const servicesIn = (language: Settings['language']) =>
      createServices({
        gateway,
        isOnline: async () => true,
        airportIndexGeneratedAt: '2026-09-06T00:00:00.000Z',
        appVersion: '0.1.0-test',
        getSettings: async () => ({ ...SETTINGS, language }),
      });

    const pt = await servicesIn('pt-BR').getReport('SBKP');
    const en = await servicesIn('en').getReport('SBKP');

    expect(pt.viewModel.blocks.map((b) => b.title)).toContain('Vento');
    expect(en.viewModel.blocks.map((b) => b.title)).toContain('Wind');
    expect(en.viewModel.highlights.map((h) => h.text).join(' ')).not.toContain('Rajada');
  });

  it('runway selecionado é propagado ao ViewModel', async () => {
    const services = makeServices(fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: false, ageMinutes: 0 }, offline: false })));
    const result = await services.getReport('SBKP', '33');
    expect(result.viewModel.runway?.selected).toBe('33');
  });
});

describe('SDD-10 — services.getRawReport', () => {
  it('devolve o texto bruto do gateway', async () => {
    const services = makeServices(fakeGateway(async () => ({ report: { icao: 'SBKP', raw: RAW, receivedAtUtc: new Date().toISOString(), provider: 'awc', fromCache: false, ageMinutes: 0 }, offline: false })));
    expect(await services.getRawReport('SBKP')).toBe(RAW);
  });

  it('RF-IPC-6: NoReportAvailableError do gateway vira NO_REPORT_AVAILABLE', async () => {
    const { NoReportAvailableError } = await import('@metar/gateway');
    const services = makeServices(fakeGateway(async () => { throw new NoReportAvailableError('SBKP'); }));
    await expect(services.getRawReport('SBKP')).rejects.toMatchObject({ code: 'NO_REPORT_AVAILABLE' });
  });

  it('RF-IPC-6: offline sem cache vira OFFLINE, não ALL_PROVIDERS_UNAVAILABLE', async () => {
    const { AllProvidersUnavailableError } = await import('@metar/gateway');
    const services = makeServices(
      fakeGateway(async () => { throw new AllProvidersUnavailableError('SBKP', ['offline']); }),
      async () => false,
    );
    await expect(services.getRawReport('SBKP')).rejects.toMatchObject({ code: 'OFFLINE' });
  });

  it('RF-IPC-6: todos os provedores indisponíveis (online) vira ALL_PROVIDERS_UNAVAILABLE', async () => {
    const { AllProvidersUnavailableError } = await import('@metar/gateway');
    const services = makeServices(fakeGateway(async () => { throw new AllProvidersUnavailableError('SBKP', ['http 500']); }));
    await expect(services.getRawReport('SBKP')).rejects.toMatchObject({ code: 'ALL_PROVIDERS_UNAVAILABLE' });
  });

  it('erro não reconhecido do gateway atravessa sem ser embrulhado em IpcError', async () => {
    const services = makeServices(fakeGateway(async () => { throw new TypeError('erro inesperado, não mapeado'); }));
    await expect(services.getRawReport('SBKP')).rejects.toBeInstanceOf(TypeError);
  });
});

describe('SDD-10 — services.getStatus', () => {
  it('CA-IPC-1-like: reflete versão e conectividade', async () => {
    const services = makeServices(fakeGateway(async () => { throw new Error('não usado'); }), async () => true);
    const status = await services.getStatus();
    expect(status.version).toBe('0.1.0-test');
    expect(status.online).toBe(true);
  });

  it('RF-PKG-11: reflete a data do build recebida por dependência', async () => {
    const services = createServices({
      gateway: fakeGateway(async () => { throw new Error('não usado'); }),
      isOnline: async () => true,
      airportIndexGeneratedAt: '2026-09-06T00:00:00.000Z',
      appVersion: '0.1.0-test',
      buildDateUtc: '2026-09-06T12:00:00.000Z',
      getSettings: async () => SETTINGS,
    });
    expect((await services.getStatus()).buildDateUtc).toBe('2026-09-06T12:00:00.000Z');
  });

  it('sem buildDateUtc (dev, não empacotado), cai para "desconhecida"', async () => {
    const services = makeServices(fakeGateway(async () => { throw new Error('não usado'); }));
    expect((await services.getStatus()).buildDateUtc).toBe('desconhecida');
  });

  it('RF-REL-15 / RF-PKG-10: expõe updateAvailable quando getUpdateInfo devolve uma versão nova', async () => {
    const services = createServices({
      gateway: fakeGateway(async () => { throw new Error('não usado'); }),
      isOnline: async () => true,
      airportIndexGeneratedAt: '2026-09-06T00:00:00.000Z',
      appVersion: '0.1.0-test',
      getSettings: async () => SETTINGS,
      getUpdateInfo: () => ({ version: '0.2.0', url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0' }),
    });
    expect((await services.getStatus()).updateAvailable).toEqual({ version: '0.2.0', url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0' });
  });

  it('sem versão nova, updateAvailable não aparece — o app nunca baixa nem instala nada (DEC-8)', async () => {
    const services = makeServices(fakeGateway(async () => { throw new Error('não usado'); }));
    expect((await services.getStatus()).updateAvailable).toBeUndefined();
  });
});
