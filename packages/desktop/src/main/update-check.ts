/**
 * SDD-15 §4 (RF-REL-15..18, RF-PKG-10) — aviso de versão nova. Só avisa; nunca baixa nem instala
 * (DEC-8). Consulta no máximo 1x/dia (RF-REL-16) e falha em silêncio sem rede — por isso
 * `fetchLatestRelease` nunca deixa o próprio `fetch` escapar como exceção daqui.
 */

import { readFile, rename, writeFile } from 'node:fs/promises';
import type { UpdateInfo } from '../shared/ipc.ts';

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

export interface LatestRelease {
  tag_name: string;
  html_url: string;
  prerelease: boolean;
  assets?: ReleaseAsset[];
}

/** RF-REL-19/20 — o que o download assistido precisa: o instalador e os checksums da MESMA release. */
export interface UpdateAssets {
  installerName: string;
  installerUrl: string;
  checksumsUrl: string;
}

export interface UpdateAvailable {
  info: UpdateInfo;
  /** Ausente quando a release não trouxe os dois artefatos — aí só resta o link. */
  assets?: UpdateAssets;
}

interface UpdateCheckCache {
  lastCheckedUtc: string;
  result?: UpdateAvailable;
}

const INSTALLER_PATTERN = /^Metaria-Setup-.*\.exe$/;
const CHECKSUMS_NAME = 'SHA256SUMS.txt';

export function pickAssets(latest: LatestRelease): UpdateAssets | undefined {
  const installer = latest.assets?.find((a) => INSTALLER_PATTERN.test(a.name));
  const checksums = latest.assets?.find((a) => a.name === CHECKSUMS_NAME);
  if (installer === undefined || checksums === undefined) return undefined;
  return { installerName: installer.name, installerUrl: installer.browser_download_url, checksumsUrl: checksums.browser_download_url };
}

/** RF-REL-15 — só é "nova" se estritamente maior que a instalada (SemVer simples, sem pré-release). */
export function isNewerVersion(current: string, candidate: string): boolean {
  const a = current.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const b = candidate.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

/** RF-REL-18 — `/releases/latest` já exclui pre-releases; aqui é só uma segunda trava. */
export function pickUpdate(currentVersion: string, latest: LatestRelease | undefined): UpdateAvailable | undefined {
  if (latest === undefined || latest.prerelease) return undefined;
  const tag = latest.tag_name.replace(/^v/, '');
  if (!isNewerVersion(currentVersion, tag)) return undefined;
  const assets = pickAssets(latest);
  return { info: { version: tag, url: latest.html_url }, ...(assets !== undefined ? { assets } : {}) };
}

/** `fetchImpl` injetável (mesmo padrão de `packages/gateway/src/providers/*`) — nenhum teste toca rede. */
export function fetchLatestReleaseFromGithub(repo = 'pedrobianco/metaria', fetchImpl: typeof fetch = fetch): () => Promise<LatestRelease> {
  return async () => {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`);
    if (!res.ok) throw new Error(`GitHub releases API: HTTP ${res.status}`);
    return (await res.json()) as LatestRelease;
  };
}

export interface CheckForUpdateDeps {
  currentVersion: string;
  cachePath: string;
  fetchLatestRelease: () => Promise<LatestRelease>;
  now?: () => number;
}

async function readCache(cachePath: string): Promise<UpdateCheckCache | undefined> {
  try {
    return JSON.parse(await readFile(cachePath, 'utf8')) as UpdateCheckCache;
  } catch {
    return undefined;
  }
}

async function writeCache(cachePath: string, cache: UpdateCheckCache): Promise<void> {
  const tmpPath = `${cachePath}.tmp`;
  await writeFile(tmpPath, JSON.stringify(cache), 'utf8');
  await rename(tmpPath, cachePath); // RNF-IPC-8 — escreve em .tmp e renomeia
}

/** RF-REL-16 — no máximo 1x/dia; sem rede (ou qualquer outra falha), devolve o último resultado
 * conhecido em cache, se houver, e nunca lança. */
export async function checkForUpdate(deps: CheckForUpdateDeps): Promise<UpdateAvailable | undefined> {
  const now = deps.now ?? Date.now;
  const cache = await readCache(deps.cachePath);

  if (cache !== undefined && now() - new Date(cache.lastCheckedUtc).getTime() < CHECK_INTERVAL_MS) {
    return cache.result;
  }

  try {
    const latest = await deps.fetchLatestRelease();
    const result = pickUpdate(deps.currentVersion, latest);
    await writeCache(deps.cachePath, { lastCheckedUtc: new Date(now()).toISOString(), ...(result !== undefined ? { result } : {}) });
    return result;
  } catch {
    return cache?.result;
  }
}
