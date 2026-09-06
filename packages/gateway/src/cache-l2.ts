/** SDD-09 (RNF-GW-2) — cache L2 persistente, TTL 6 h, escrita atômica (RNF-IPC-8). */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RawReport } from './types.ts';

const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

export interface L2Cache {
  get(icao: string): Promise<RawReport | undefined>;
  set(icao: string, report: RawReport): Promise<void>;
}

interface L2File {
  entries: Record<string, RawReport>;
}

export function createL2Cache(filePath: string, ttlMs: number = DEFAULT_TTL_MS, now: () => number = Date.now): L2Cache {
  async function load(): Promise<L2File> {
    try {
      const text = await readFile(filePath, 'utf8');
      return JSON.parse(text) as L2File;
    } catch {
      return { entries: {} };
    }
  }

  return {
    async get(icao) {
      const file = await load();
      const entry = file.entries[icao];
      if (entry === undefined) return undefined;
      const ageMs = now() - new Date(entry.receivedAtUtc).getTime();
      if (ageMs > ttlMs) return undefined;
      return entry;
    },
    async set(icao, report) {
      const file = await load();
      file.entries[icao] = report;
      await mkdir(path.dirname(filePath), { recursive: true });
      const tmpPath = `${filePath}.tmp`;
      await writeFile(tmpPath, JSON.stringify(file), 'utf8');
      await rename(tmpPath, filePath); // RNF-IPC-8 — escreve em .tmp e renomeia
    },
  };
}
