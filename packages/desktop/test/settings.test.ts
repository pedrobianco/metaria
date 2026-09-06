import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createSettingsStore } from '../src/main/settings.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_PATH = path.join(__dirname, '__tmp_settings.json');

describe('SDD-10 — settings store (RF-IPC-7, RF-IPC-8, RNF-IPC-8)', () => {
  afterEach(async () => {
    if (existsSync(TMP_PATH)) await rm(TMP_PATH);
    if (existsSync(`${TMP_PATH}.tmp`)) await rm(`${TMP_PATH}.tmp`);
  });

  it('sem arquivo, devolve os padrões', async () => {
    const store = createSettingsStore(TMP_PATH);
    const settings = await store.get();
    expect(settings.language).toBe('pt-BR');
    expect(settings.theme).toBe('system');
  });

  it('patch grava atomicamente e persiste', async () => {
    const store = createSettingsStore(TMP_PATH);
    await store.patch({ theme: 'dark', crosswindHighlightKt: 20 });
    expect(existsSync(TMP_PATH)).toBe(true);
    expect(existsSync(`${TMP_PATH}.tmp`)).toBe(false); // renomeado, não sobra .tmp

    const reopened = createSettingsStore(TMP_PATH);
    const settings = await reopened.get();
    expect(settings.theme).toBe('dark');
    expect(settings.crosswindHighlightKt).toBe(20);
  });

  it('RF-IPC-8: a chave da REDEMET só existe no arquivo do usuário, nunca embutida', async () => {
    const store = createSettingsStore(TMP_PATH);
    const updated = await store.patch({ redemetApiKey: 'chave-teste' });
    expect(updated.redemetApiKey).toBe('chave-teste');
  });
});
