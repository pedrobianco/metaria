/**
 * SDD-12 §Metas de qualidade — gate sobre o corpus real (RF-TST-1, RNF-TST-2,
 * CA-VAL-3). Só roda quando `fixtures/corpus/*.txt` existe localmente (via
 * `npm run fetch-corpus`): o corpus é gitignorado e nenhum teste toca rede
 * (RNF-TST-1), então em CI ou num clone novo esta suíte não encontra corpus
 * e pula — sem falhar o build por falta de rede.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { normalizeRaw } from '../src/normalize.ts';
import { parseMetar } from '../src/parse.ts';
import { tokenize } from '../src/tokenizer.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = path.resolve(__dirname, '../../../fixtures/corpus');
const BASELINE_PATH = path.join(CORPUS_DIR, 'baseline.json');

function loadCorpus(): string[] {
  if (!existsSync(CORPUS_DIR)) return [];
  const lines: string[] = [];
  for (const file of readdirSync(CORPUS_DIR)) {
    if (!file.endsWith('.txt')) continue;
    const text = readFileSync(path.join(CORPUS_DIR, file), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      if (line.trim().length > 0) lines.push(line);
    }
  }
  return lines;
}

const corpus = loadCorpus();
// RNF-TST-2 — ctx.now é sempre injetado; o corpus congelado nunca depende do relógio real.
const NOW = new Date('2026-09-06T12:00:00Z');

describe.skipIf(corpus.length === 0)('SDD-12 — gate sobre o corpus real', () => {
  it('CA-TST-1 / RF-TST-1 / RNF-TST-2: 0 exceções em LENIENT sobre o corpus real', () => {
    for (const raw of corpus) {
      expect(() => parseMetar(raw, { now: NOW })).not.toThrow();
    }
  });

  it('SDD-12 (metas de qualidade): menos de 0,5% de tokens não reconhecidos', () => {
    let totalTokens = 0;
    let unrecognized = 0;
    for (const raw of corpus) {
      const obs = parseMetar(raw, { now: NOW });
      unrecognized += obs.diagnostics.unrecognized.length;
      totalTokens += tokenize(normalizeRaw(raw).text).length;
    }
    const rate = unrecognized / totalTokens;
    console.log(
      `  corpus: ${corpus.length} informes, ${totalTokens} tokens, ${unrecognized} não reconhecidos (${(rate * 100).toFixed(3)}%)`,
    );
    expect(rate).toBeLessThan(0.005);
  });

  it('CA-VAL-3: a taxa de warnings não regride mais de 20% sobre a baseline', () => {
    let warningCount = 0;
    for (const raw of corpus) {
      warningCount += parseMetar(raw, { now: NOW }).diagnostics.warnings.length;
    }
    const rate = warningCount / corpus.length;
    console.log(`  corpus: taxa de warnings = ${rate.toFixed(4)} por informe`);

    if (existsSync(BASELINE_PATH)) {
      const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as { warningsPerReport: number };
      expect(rate).toBeLessThanOrEqual(baseline.warningsPerReport * 1.2);
    } else {
      writeFileSync(
        BASELINE_PATH,
        `${JSON.stringify({ warningsPerReport: rate, recordedAt: new Date().toISOString() }, null, 2)}\n`,
        'utf8',
      );
      console.log('  baseline de warnings gravada (primeira execução).');
    }
  });
});
