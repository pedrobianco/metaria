import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createWindowStateStore, fitsAnyDisplay, type Display } from '../src/main/window-state.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_PATH = path.join(__dirname, '__tmp_window_state.json');

const ONE_MONITOR: Display[] = [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }];

describe('SDD-10 — window state (RF-IPC-13)', () => {
  afterEach(async () => {
    if (existsSync(TMP_PATH)) await rm(TMP_PATH);
  });

  it('posição dentro do monitor atual é aceita', () => {
    expect(fitsAnyDisplay({ x: 100, y: 100, width: 800, height: 600 }, ONE_MONITOR)).toBe(true);
  });

  it('posição fora de qualquer monitor é rejeitada (monitor externo desconectado)', () => {
    expect(fitsAnyDisplay({ x: 5000, y: 5000, width: 800, height: 600 }, ONE_MONITOR)).toBe(false);
  });

  it('sem x/y salvos, não cabe em monitor nenhum', () => {
    expect(fitsAnyDisplay({ width: 800, height: 600 }, ONE_MONITOR)).toBe(false);
  });

  it('sem arquivo, devolve o tamanho padrão', async () => {
    const store = createWindowStateStore(TMP_PATH);
    const state = await store.get(ONE_MONITOR);
    expect(state.width).toBeGreaterThan(0);
    expect(state.height).toBeGreaterThan(0);
  });

  it('grava e recupera posição válida', async () => {
    const store = createWindowStateStore(TMP_PATH);
    await store.set({ x: 200, y: 150, width: 1024, height: 768 });
    const reopened = createWindowStateStore(TMP_PATH);
    const state = await reopened.get(ONE_MONITOR);
    expect(state).toMatchObject({ x: 200, y: 150, width: 1024, height: 768 });
  });

  it('descarta x/y de um monitor que não existe mais, mantém o tamanho', async () => {
    const store = createWindowStateStore(TMP_PATH);
    await store.set({ x: 9000, y: 9000, width: 1024, height: 768 });
    const state = await store.get(ONE_MONITOR);
    expect(state.x).toBeUndefined();
    expect(state.width).toBe(1024);
  });
});
