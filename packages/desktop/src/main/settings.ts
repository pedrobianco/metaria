/** SDD-10 (RF-IPC-7, RF-IPC-8, RNF-IPC-8) — preferências e chave da REDEMET, gravação atômica. */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SETTINGS, type Settings } from '../shared/ipc.ts';

export function createSettingsStore(filePath: string) {
  async function read(): Promise<Settings> {
    try {
      const text = await readFile(filePath, 'utf8');
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(text) as Partial<Settings>) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async function write(settings: Settings): Promise<void> {
    await mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    await writeFile(tmpPath, JSON.stringify(settings, null, 2), 'utf8');
    await rename(tmpPath, filePath); // RNF-IPC-8
  }

  return {
    get: read,
    async patch(update: Partial<Settings>): Promise<Settings> {
      const current = await read();
      const next = { ...current, ...update };
      await write(next);
      return next;
    },
  };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;
