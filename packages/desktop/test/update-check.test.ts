import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkForUpdate, fetchLatestReleaseFromGithub, isNewerVersion, pickUpdate, type LatestRelease } from '../src/main/update-check.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_PATH = path.join(__dirname, '__tmp_update_check.json');

function release(overrides: Partial<LatestRelease> = {}): LatestRelease {
  return { tag_name: 'v0.2.0', html_url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0', prerelease: false, ...overrides };
}

describe('SDD-15 — isNewerVersion / pickUpdate (RF-REL-15, RF-REL-18)', () => {
  it('RF-REL-15: versão maior é nova', () => {
    expect(isNewerVersion('0.1.0', '0.2.0')).toBe(true);
    expect(isNewerVersion('0.1.9', '0.2.0')).toBe(true);
  });

  it('versão igual ou menor não é nova', () => {
    expect(isNewerVersion('0.2.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.2.0', '0.1.9')).toBe(false);
  });

  it('RF-REL-15: pickUpdate devolve a versão (sem "v") e a URL quando há release mais nova', () => {
    expect(pickUpdate('0.1.0', release({ tag_name: 'v0.2.0' }))?.info).toEqual({
      version: '0.2.0',
      url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0',
    });
  });

  it('sem release nenhuma, devolve undefined', () => {
    expect(pickUpdate('0.1.0', undefined)).toBeUndefined();
  });

  it('RF-REL-18: pre-release nunca gera aviso, mesmo com tag maior', () => {
    expect(pickUpdate('0.1.0', release({ tag_name: 'v9.9.9', prerelease: true }))).toBeUndefined();
  });

  it('versão atual já é a mais nova: nenhum aviso', () => {
    expect(pickUpdate('0.2.0', release({ tag_name: 'v0.2.0' }))).toBeUndefined();
  });
});

describe('SDD-15 — fetchLatestReleaseFromGithub (RNF-TST-1: fetch injetável, nenhum teste toca rede)', () => {
  it('busca o repositório certo e devolve o JSON da resposta', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => release({ tag_name: 'v0.3.0' }) });
    const result = await fetchLatestReleaseFromGithub('pedrobianco/metaria', fakeFetch as unknown as typeof fetch)();
    expect(fakeFetch).toHaveBeenCalledWith('https://api.github.com/repos/pedrobianco/metaria/releases/latest');
    expect(result.tag_name).toBe('v0.3.0');
  });

  it('HTTP não-ok lança (checkForUpdate trata isso como falha silenciosa)', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    await expect(fetchLatestReleaseFromGithub('pedrobianco/metaria', fakeFetch as unknown as typeof fetch)()).rejects.toThrow('HTTP 404');
  });
});

describe('SDD-15 — checkForUpdate (RF-REL-16, RNF-TST-1)', () => {
  afterEach(async () => {
    if (existsSync(TMP_PATH)) await rm(TMP_PATH);
  });

  it('RF-REL-16: consulta e grava o resultado em cache', async () => {
    let calls = 0;
    const result = await checkForUpdate({
      currentVersion: '0.1.0',
      cachePath: TMP_PATH,
      fetchLatestRelease: async () => {
        calls += 1;
        return release({ tag_name: 'v0.2.0' });
      },
    });
    expect(result?.info).toEqual({ version: '0.2.0', url: expect.stringContaining('v0.2.0') });
    expect(calls).toBe(1);
    expect(existsSync(TMP_PATH)).toBe(true);
  });

  it('RF-REL-16: dentro de 24h do último check, não consulta de novo — devolve o cache', async () => {
    let now = 0;
    let calls = 0;
    const deps = {
      currentVersion: '0.1.0',
      cachePath: TMP_PATH,
      now: () => now,
      fetchLatestRelease: async () => {
        calls += 1;
        return release({ tag_name: 'v0.2.0' });
      },
    };
    await checkForUpdate(deps);
    now += 23 * 60 * 60 * 1000;
    const second = await checkForUpdate(deps);
    expect(calls).toBe(1);
    expect(second?.info).toEqual({ version: '0.2.0', url: expect.stringContaining('v0.2.0') });
  });

  it('depois de 24h, consulta de novo', async () => {
    let now = 0;
    let calls = 0;
    const deps = {
      currentVersion: '0.1.0',
      cachePath: TMP_PATH,
      now: () => now,
      fetchLatestRelease: async () => {
        calls += 1;
        return release({ tag_name: 'v0.2.0' });
      },
    };
    await checkForUpdate(deps);
    now += 24 * 60 * 60 * 1000 + 1;
    await checkForUpdate(deps);
    expect(calls).toBe(2);
  });

  it('RF-REL-16: sem rede, falha em silêncio e devolve o cache anterior, nunca lança', async () => {
    let now = 0;
    const okDeps = {
      currentVersion: '0.1.0',
      cachePath: TMP_PATH,
      now: () => now,
      fetchLatestRelease: async () => release({ tag_name: 'v0.2.0' }),
    };
    await checkForUpdate(okDeps);
    now += 24 * 60 * 60 * 1000 + 1;

    const offlineResult = await checkForUpdate({
      ...okDeps,
      fetchLatestRelease: async () => {
        throw new Error('offline');
      },
    });
    expect(offlineResult?.info).toEqual({ version: '0.2.0', url: expect.stringContaining('v0.2.0') });
  });

  it('RF-REL-16: sem rede e sem cache anterior, devolve undefined sem lançar', async () => {
    await expect(
      checkForUpdate({
        currentVersion: '0.1.0',
        cachePath: TMP_PATH,
        fetchLatestRelease: async () => {
          throw new Error('offline');
        },
      }),
    ).resolves.toBeUndefined();
  });
});
