/**
 * SDD-15 (RF-REL-11) — corpo da GitHub Release: a seção do CHANGELOG.md correspondente à versão,
 * os checksums (SHA256SUMS.txt) e o aviso do SmartScreen (DEC-7, RF-PKG-8) — nunca escondido.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export const SMARTSCREEN_NOTICE =
  '**Aviso do SmartScreen:** este executável não é assinado digitalmente (DEC-7). O Windows vai ' +
  'exibir "O Windows protegeu o computador" na primeira execução — clique em "Mais informações" ' +
  'e depois em "Executar assim mesmo".';

/** Extrai a seção de uma versão do CHANGELOG (formato Keep a Changelog) — o cabeçalho da versão
 * pedida até o próximo cabeçalho de nível 2 (`## `), sem incluir nenhum dos dois cabeçalhos. */
export function extractChangelogSection(changelog: string, version: string): string {
  const lines = changelog.split('\n');
  const startPattern = new RegExp(`^##\\s+\\[?${version.replace(/\./g, '\\.')}\\]?`);
  const startIndex = lines.findIndex((l) => startPattern.test(l));
  if (startIndex === -1) return '';
  const rest = lines.slice(startIndex + 1);
  const endOffset = rest.findIndex((l) => /^##\s+/.test(l));
  const section = endOffset === -1 ? rest : rest.slice(0, endOffset);
  return section.join('\n').trim();
}

export function buildReleaseNotes(opts: { changelog: string; version: string; checksums: string }): string {
  const section = extractChangelogSection(opts.changelog, opts.version);
  const parts = [
    section.length > 0 ? section : `_Ver CHANGELOG.md para os detalhes da v${opts.version}._`,
    '## Checksums (SHA-256)',
    ['```', opts.checksums.trim(), '```'].join('\n'), // uma parte só: sem linha em branco dentro da cerca
    SMARTSCREEN_NOTICE,
  ];
  return `${parts.join('\n\n')}\n`;
}

function main(): void {
  const version = process.argv[2];
  if (version === undefined) {
    console.error('uso: node scripts/build-release-notes.ts <versão> [caminho do SHA256SUMS.txt] [caminho de saída]');
    process.exitCode = 1;
    return;
  }
  const checksumsPath = process.argv[3] ?? path.join(REPO_ROOT, 'dist', 'SHA256SUMS.txt');
  const outPath = process.argv[4] ?? path.join(REPO_ROOT, 'release-notes.md');

  const changelog = readFileSync(path.join(REPO_ROOT, 'CHANGELOG.md'), 'utf8');
  const checksums = readFileSync(checksumsPath, 'utf8');
  writeFileSync(outPath, buildReleaseNotes({ changelog, version, checksums }), 'utf8');
  console.log(`release notes escritas em ${outPath}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
