/**
 * SDD-15 §4 (RF-REL-19..22) — atualização assistida. `fetch` sempre injetado: nenhum teste baixa
 * nada de verdade (`RNF-TST-1`, `RNF-REL-3`).
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickAssets, type LatestRelease } from '../src/main/update-check.ts';
import { downloadUpdate, expectedHashFor, parseChecksums, sha256OfFile } from '../src/main/update-download.ts';

const INSTALLER = 'Metaria-Setup-0.3.0.exe';
const CONTENT = 'conteúdo-de-mentira-do-instalador';
const HASH = createHash('sha256').update(CONTENT).digest('hex');

const ASSETS = {
  installerName: INSTALLER,
  installerUrl: `https://github.com/pedrobianco/metaria/releases/download/v0.3.0/${INSTALLER}`,
  checksumsUrl: 'https://github.com/pedrobianco/metaria/releases/download/v0.3.0/SHA256SUMS.txt',
};

let tmpDirs: string[] = [];
function tmpDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'metaria-update-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(async () => {
  for (const dir of tmpDirs) await rm(dir, { recursive: true, force: true });
  tmpDirs = [];
});

/** Resposta mínima que o downloader consome: texto para o checksums, stream para o binário. */
function fakeFetch(files: Record<string, string>, opts: { status?: number } = {}) {
  return vi.fn(async (url: string) => {
    const body = files[url];
    if (body === undefined || opts.status !== undefined) return { ok: false, status: opts.status ?? 404, body: null };
    return {
      ok: true,
      status: 200,
      text: async () => body,
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(body));
          controller.close();
        },
      }),
    };
  }) as unknown as typeof fetch;
}

describe('SDD-15 — leitura do SHA256SUMS (RF-REL-20)', () => {
  it('aceita o formato binário do sha256sum (`<hash> *<arquivo>`), que é o que o CI gera', () => {
    const text = `${HASH} *${INSTALLER}\ndeadbeef${'0'.repeat(56)} *Metaria-0.3.0-portable.exe\n`;
    expect(expectedHashFor(text, INSTALLER)).toBe(HASH);
    expect(parseChecksums(text).size).toBe(2);
  });

  it('aceita também o formato texto (dois espaços)', () => {
    expect(expectedHashFor(`${HASH}  ${INSTALLER}`, INSTALLER)).toBe(HASH);
  });

  it('arquivo que não consta devolve undefined, sem lançar', () => {
    expect(expectedHashFor(`${HASH} *outro.exe`, INSTALLER)).toBeUndefined();
  });

  it('linhas de lixo são ignoradas', () => {
    expect(expectedHashFor(`# comentário\n\n${HASH} *${INSTALLER}`, INSTALLER)).toBe(HASH);
  });
});

describe('SDD-15 — escolha dos assets da release (RF-REL-19)', () => {
  const base: LatestRelease = { tag_name: 'v0.3.0', html_url: 'https://x', prerelease: false };

  it('acha o instalador e os checksums pelo nome', () => {
    const assets = pickAssets({
      ...base,
      assets: [
        { name: 'Metaria-0.3.0-portable.exe', browser_download_url: 'https://p' },
        { name: INSTALLER, browser_download_url: 'https://i' },
        { name: 'SHA256SUMS.txt', browser_download_url: 'https://c' },
      ],
    });
    expect(assets).toEqual({ installerName: INSTALLER, installerUrl: 'https://i', checksumsUrl: 'https://c' });
  });

  it('faltando o checksums, não oferece download assistido — só resta o link', () => {
    expect(pickAssets({ ...base, assets: [{ name: INSTALLER, browser_download_url: 'https://i' }] })).toBeUndefined();
  });

  it('release sem assets nenhum (ou só com o portátil) também não oferece', () => {
    expect(pickAssets(base)).toBeUndefined();
    expect(pickAssets({ ...base, assets: [{ name: 'Metaria-0.3.0-portable.exe', browser_download_url: 'https://p' }] })).toBeUndefined();
  });
});

describe('SDD-15 — downloadUpdate (RF-REL-20, RF-REL-22)', () => {
  it('baixa, confere o hash e devolve o caminho do instalador', async () => {
    const dir = tmpDir();
    const target = await downloadUpdate({
      assets: ASSETS,
      destDir: dir,
      fetchImpl: fakeFetch({ [ASSETS.checksumsUrl]: `${HASH} *${INSTALLER}`, [ASSETS.installerUrl]: CONTENT }),
    });

    expect(target).toBe(path.join(dir, INSTALLER));
    expect(readFileSync(target, 'utf8')).toBe(CONTENT);
    expect(await sha256OfFile(target)).toBe(HASH);
  });

  /** O ponto do requisito: hash diferente não pode virar um .exe executável no disco do usuário. */
  it('hash divergente descarta o arquivo e lança', async () => {
    const dir = tmpDir();
    const wrongHash = createHash('sha256').update('outra coisa').digest('hex');

    await expect(
      downloadUpdate({
        assets: ASSETS,
        destDir: dir,
        fetchImpl: fakeFetch({ [ASSETS.checksumsUrl]: `${wrongHash} *${INSTALLER}`, [ASSETS.installerUrl]: CONTENT }),
      }),
    ).rejects.toThrow(/não confere/);

    expect(existsSync(path.join(dir, INSTALLER)), 'o arquivo não verificado não pode ficar no disco').toBe(false);
  });

  it('instalador ausente do SHA256SUMS lança antes de baixar qualquer coisa', async () => {
    const dir = tmpDir();
    const fetchImpl = fakeFetch({ [ASSETS.checksumsUrl]: `${HASH} *outro.exe`, [ASSETS.installerUrl]: CONTENT });

    await expect(downloadUpdate({ assets: ASSETS, destDir: dir, fetchImpl })).rejects.toThrow(/não consta/);
    expect(existsSync(path.join(dir, INSTALLER))).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1); // só o checksums
  });

  it('RF-REL-22: falha de rede vira erro, não trava nem deixa lixo', async () => {
    const dir = tmpDir();
    await expect(
      downloadUpdate({ assets: ASSETS, destDir: dir, fetchImpl: fakeFetch({}, { status: 503 }) }),
    ).rejects.toThrow(/HTTP 503/);
    expect(existsSync(path.join(dir, INSTALLER))).toBe(false);
  });

  it('RNF-REL-3: o `fetch` é injetável — a suíte inteira roda sem tocar a rede', async () => {
    const dir = tmpDir();
    const fetchImpl = fakeFetch({ [ASSETS.checksumsUrl]: `${HASH} *${INSTALLER}`, [ASSETS.installerUrl]: CONTENT });
    await downloadUpdate({ assets: ASSETS, destDir: dir, fetchImpl });

    // Só as duas URLs da própria release, nenhuma outra saída.
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const [url] of (fetchImpl as unknown as { mock: { calls: [string][] } }).mock.calls) {
      expect(url.startsWith('https://github.com/pedrobianco/metaria/releases/'), url).toBe(true);
    }
  });
});
