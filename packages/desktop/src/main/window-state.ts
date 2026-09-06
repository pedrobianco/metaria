/** SDD-10 (RF-IPC-7, RF-IPC-13, RNF-IPC-8) — posição e tamanho da janela, validados contra os monitores atuais. */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

const DEFAULT_STATE: WindowState = { width: 1024, height: 768 };

export interface Display {
  bounds: { x: number; y: number; width: number; height: number };
}

/** RF-IPC-13 — descarta posição fora de qualquer monitor atual (ex.: monitor externo desconectado). */
export function fitsAnyDisplay(state: WindowState, displays: readonly Display[]): boolean {
  if (state.x === undefined || state.y === undefined) return false;
  return displays.some(
    (d) =>
      state.x! >= d.bounds.x - state.width &&
      state.x! <= d.bounds.x + d.bounds.width &&
      state.y! >= d.bounds.y - state.height &&
      state.y! <= d.bounds.y + d.bounds.height,
  );
}

export function createWindowStateStore(filePath: string) {
  async function read(displays: readonly Display[]): Promise<WindowState> {
    try {
      const text = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(text) as WindowState;
      return fitsAnyDisplay(parsed, displays) ? parsed : { width: parsed.width, height: parsed.height };
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  async function write(state: WindowState): Promise<void> {
    await mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    await writeFile(tmpPath, JSON.stringify(state), 'utf8');
    await rename(tmpPath, filePath);
  }

  return { get: read, set: write };
}

export type WindowStateStore = ReturnType<typeof createWindowStateStore>;
