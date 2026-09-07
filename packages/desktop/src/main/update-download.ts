/**
 * SDD-15 §4 (RF-REL-19..22) — atualização assistida. Baixa o instalador da release, confere o
 * SHA-256 contra o `SHA256SUMS.txt` da MESMA release e devolve o caminho. Quem abre e quem
 * instala é o `main/index.ts` e o NSIS — aqui não se executa nada (`DEC-8`).
 *
 * Isso é integridade, não autenticidade: pega download corrompido ou truncado, não pega release
 * comprometida. Autenticidade continua sendo o HTTPS ao GitHub, enquanto não houver assinatura
 * (`DEC-7`).
 */

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { UpdateAssets } from './update-check.ts';

/**
 * Saída do `sha256sum`: `<hash> *<arquivo>` (modo binário, que é o que o CI gera) ou
 * `<hash>  <arquivo>` (modo texto). Aceita os dois.
 */
export function parseChecksums(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split('\n')) {
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line);
    if (match !== null) map.set(match[2]!, match[1]!.toLowerCase());
  }
  return map;
}

export function expectedHashFor(checksumsText: string, fileName: string): string | undefined {
  return parseChecksums(checksumsText).get(fileName);
}

export async function sha256OfFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
}

export interface DownloadUpdateDeps {
  assets: UpdateAssets;
  destDir: string;
  fetchImpl?: typeof fetch;
}

/** Devolve o caminho do instalador já verificado. Lança se qualquer etapa falhar (RF-REL-22). */
export async function downloadUpdate(deps: DownloadUpdateDeps): Promise<string> {
  const fetchImpl = deps.fetchImpl ?? fetch;

  const checksumsRes = await fetchImpl(deps.assets.checksumsUrl);
  if (!checksumsRes.ok) throw new Error(`checksums: HTTP ${checksumsRes.status}`);
  const expected = expectedHashFor(await checksumsRes.text(), deps.assets.installerName);
  if (expected === undefined) throw new Error(`${deps.assets.installerName} não consta no SHA256SUMS.txt da release`);

  const target = path.join(deps.destDir, deps.assets.installerName);
  const res = await fetchImpl(deps.assets.installerUrl);
  if (!res.ok || res.body === null) throw new Error(`instalador: HTTP ${res.status}`);
  // Em streaming: o instalador tem ~108 MB e não precisa passar inteiro pela memória.
  await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(target));

  const actual = await sha256OfFile(target);
  if (actual !== expected) {
    await rm(target, { force: true }); // não deixa um binário não verificado no disco do usuário
    throw new Error('o instalador baixado não confere com o hash publicado — download descartado');
  }

  return target;
}
