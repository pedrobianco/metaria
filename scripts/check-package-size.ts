/**
 * SDD-14 (RNF-PKG-2) / SDD-15 (RNF-REL-2) — instalador e portátil ≤ 150 MB; app instalado
 * ≤ 400 MB; e regressão de 20% sobre uma baseline falha o build (mesmo padrão de
 * `fixtures/corpus/baseline.json` para `CA-VAL-3`). Só faz sentido depois de `npm run build:win`
 * — roda no job de release (`windows-latest`), nunca no `ci.yml` (RNF-CI-1: sem os `.exe` reais
 * não há o que medir).
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const BASELINE_PATH = path.join(REPO_ROOT, 'fixtures', 'packaging', 'size-baseline.json');

const INSTALLER_MAX_BYTES = 150 * 1024 * 1024;
const UNPACKED_MAX_BYTES = 400 * 1024 * 1024;
const REGRESSION_TOLERANCE = 1.2;

export interface PackageSizes {
  installerBytes: number;
  portableBytes: number;
  unpackedBytes: number;
}

export interface SizeBaseline {
  installerBytes: number;
  portableBytes: number;
  unpackedBytes: number;
  recordedAt: string;
}

export interface SizeCheckResult {
  ok: boolean;
  issues: string[];
}

function mb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

/** RNF-PKG-2 / RNF-REL-2 — pura, testável sem precisar de um `.exe` real. */
export function checkSizes(sizes: PackageSizes, baseline?: SizeBaseline): SizeCheckResult {
  const issues: string[] = [];

  if (sizes.installerBytes > INSTALLER_MAX_BYTES) {
    issues.push(`instalador ${mb(sizes.installerBytes)} MB excede o limite de 150 MB`);
  }
  if (sizes.portableBytes > INSTALLER_MAX_BYTES) {
    issues.push(`portátil ${mb(sizes.portableBytes)} MB excede o limite de 150 MB`);
  }
  if (sizes.unpackedBytes > UNPACKED_MAX_BYTES) {
    issues.push(`app instalado ${mb(sizes.unpackedBytes)} MB excede o limite de 400 MB`);
  }

  if (baseline !== undefined) {
    if (sizes.installerBytes > baseline.installerBytes * REGRESSION_TOLERANCE) {
      issues.push(`instalador ${mb(sizes.installerBytes)} MB regride mais de 20% sobre a baseline (${mb(baseline.installerBytes)} MB)`);
    }
    if (sizes.portableBytes > baseline.portableBytes * REGRESSION_TOLERANCE) {
      issues.push(`portátil ${mb(sizes.portableBytes)} MB regride mais de 20% sobre a baseline (${mb(baseline.portableBytes)} MB)`);
    }
    if (sizes.unpackedBytes > baseline.unpackedBytes * REGRESSION_TOLERANCE) {
      issues.push(`app instalado ${mb(sizes.unpackedBytes)} MB regride mais de 20% sobre a baseline (${mb(baseline.unpackedBytes)} MB)`);
    }
  }

  return { ok: issues.length === 0, issues };
}

function dirSizeBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    total += st.isDirectory() ? dirSizeBytes(full) : st.size;
  }
  return total;
}

function findOne(pattern: RegExp): string {
  const matches = readdirSync(DIST_DIR).filter((f) => pattern.test(f));
  if (matches.length === 0) throw new Error(`nenhum arquivo em dist/ bate com ${pattern}`);
  // Medir o artefato errado em silêncio é pior que falhar: acontece quando sobra build antigo
  // de outra versão no dist/ local (no CI o workspace é sempre limpo).
  if (matches.length > 1) {
    throw new Error(`mais de um arquivo em dist/ bate com ${pattern}: ${matches.join(', ')} — limpe o dist/ antes`);
  }
  return path.join(DIST_DIR, matches[0]!);
}

function measure(): PackageSizes {
  return {
    installerBytes: statSync(findOne(/^Metaria-Setup-.*\.exe$/)).size,
    portableBytes: statSync(findOne(/^Metaria-.*-portable\.exe$/)).size,
    unpackedBytes: dirSizeBytes(path.join(DIST_DIR, 'win-unpacked')),
  };
}

function main(): void {
  const sizes = measure();
  const baseline = existsSync(BASELINE_PATH) ? (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as SizeBaseline) : undefined;
  const result = checkSizes(sizes, baseline);

  console.log(`instalador: ${mb(sizes.installerBytes)} MB · portátil: ${mb(sizes.portableBytes)} MB · instalado: ${mb(sizes.unpackedBytes)} MB`);

  if (baseline === undefined) {
    mkdirSync(path.dirname(BASELINE_PATH), { recursive: true }); // fixtures/packaging/ pode não existir ainda
    writeFileSync(BASELINE_PATH, `${JSON.stringify({ ...sizes, recordedAt: new Date().toISOString() }, null, 2)}\n`, 'utf8');
    console.log('baseline de tamanho gravada (primeira execução).');
  }

  if (!result.ok) {
    for (const issue of result.issues) console.error(`FALHA: ${issue}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
