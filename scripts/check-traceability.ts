/**
 * SDD-12 (RF-TST-3, RF-TST-4) — rastreabilidade entre as specs e os testes.
 *
 * Varre `docs/sdd` extraindo todo `RF-` e `RNF-`, varre os nomes de teste
 * (`it`, `test`, `describe`) dentro de cada pacote em `packages`, procurando
 * esses mesmos IDs, e falha se algum requisito exigível agora não tiver
 * cobertura.
 *
 * "Exigível agora" não é "todo requisito de todas as 16 specs": um ID como
 * `RF-APT-5` não tem como ter teste antes de `@metar/airports` existir, e
 * cobrar isso deixaria o build vermelho até o projeto inteiro fechar. O gate
 * é decidido pelo **prefixo do módulo** dentro do ID (o "APT" em
 * `RF-APT-5`), não pelo arquivo SDD onde ele aparece — um requisito é
 * citado, em prosa, por outras specs além da que o define (ex.: SDD-15 cita
 * `RNF-IPC-5`), e amarrar o gate ao arquivo contaria esse requisito como
 * pertencendo a duas fases ao mesmo tempo. Por prefixo, cada requisito tem
 * exatamente um dono.
 *
 * Um pequeno número de requisitos não é "comportamento de software" (regra
 * de mensagem de commit, disciplina de atualizar a spec antes do código,
 * fronteira de import verificada por lint) ou descreve algo explicitamente
 * não bloqueante (RF-TST-5). Esses ficam em `DEFERRED`, com o motivo, e
 * aparecem no relatório como "adiado" — nem cobertos, nem contados como
 * falha.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SDD_DIR = path.join(REPO_ROOT, 'docs', 'sdd');
const REPORT_PATH = path.join(REPO_ROOT, 'reports', 'traceability.json');

const ID_RE = /\bR(?:F|NF)-[A-Z]+-\d+\b/g;
const TEST_CALL_RE = /\b(?:it|test|describe)(?:\.(?:skip|only|todo))?\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;

/**
 * Gate por prefixo de módulo. `null` = sempre exigido (núcleo já existe
 * desde F0/F1). String = caminho no repo cujo `existsSync` liga o gate.
 * `undefined` (prefixo ausente do mapa) = tratado como pendente por padrão
 * — nunca bloqueia o build por um prefixo novo que este script não conhece.
 */
const PREFIX_GATE: Record<string, string | null> = {
  MOD: null,
  NRM: null,
  TOK: null,
  ENG: null,
  RDR: null,
  VAL: null,
  TST: null,
  REP: null,
  CI: null,
  ENR: 'packages/core/src/enrich',
  HL: 'packages/core/src/highlights',
  APT: 'packages/airports',
  GW: 'packages/gateway',
  IPC: 'packages/desktop',
  VM: 'packages/viewmodel',
  UI: 'packages/web',
  PKG: 'electron-builder.yml',
  REL: '.github/workflows/release.yml',
};

/** `GEN` é o único prefixo que mistura fases — cada princípio geral só é
 * verificável quando o módulo a que se refere existe. */
const GEN_GATE: Record<string, string | null> = {
  'RNF-GEN-1': null,
  'RNF-GEN-2': null,
  'RNF-GEN-3': null,
  'RNF-GEN-4': 'packages/core/src/enrich',
  'RNF-GEN-5': null,
  'RNF-GEN-6': 'packages/core/src/highlights',
  'RNF-GEN-7': 'packages/web',
};

/** Exceções pontuais a um gate por prefixo. */
const ID_GATE_OVERRIDE: Record<string, string | null> = {
  // electron/electron-builder só fazem sentido quando o desktop existir.
  'RNF-REP-6': 'packages/desktop',
};

/** Requisitos que não são (ou ainda não são) verificáveis por um teste nomeado. */
const DEFERRED: Record<string, string> = {
  'RF-TST-5':
    'a própria spec descreve um job semanal e não bloqueante; depende de credenciais de ' +
    'terceiros (AVWX/CheckWX) e de agendamento de CI que só faz sentido a partir de F11.',
  'RNF-REP-1':
    'verificado por regra de lint de dependências entre pacotes, não por teste nomeado; ' +
    'com um único pacote (core) ainda não há fronteira entre pacotes para violar.',
  'RNF-REP-4':
    'convenção de mensagem de commit — regra de processo humano, não comportamento de ' +
    'software; não é verificável por um teste automatizado.',
  'RNF-REP-5':
    '"spec antes do código" é disciplina de processo humano, não comportamento de ' +
    'software; não é verificável por um teste automatizado.',
  'RF-CI-6':
    'proteção de branch configurada na interface do GitHub (a própria spec diz isso); ' +
    'não existe em arquivo do repositório para um teste ler.',
  'RF-CI-7':
    'mesma natureza de RF-CI-6 — configuração da interface do GitHub, não de arquivo.',
  'RNF-CI-2':
    'meta de duração é medida no tempo real de execução do workflow, não é algo estático ' +
    'que um teste possa ler do arquivo YAML.',
  'RNF-IPC-9':
    'meta de tempo (< 2 s até a janela aparecer) numa "máquina comum" — medido manualmente no ' +
    'app empacotado real, não é algo que um teste unitário possa cronometrar de forma confiável.',
  'RF-REL-5':
    'tag anotada (git tag -a) é um hábito de quem publica a release, não um arquivo do ' +
    'repositório — não há o que um teste leia para confirmar isso antes do fato.',
};

interface RequirementLocation {
  id: string;
  sddFile: string;
}

function walk(dir: string, predicate: (file: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === 'node_modules') continue;
      walk(full, predicate, out);
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

/** Cada ID é atribuído, para fins de relatório, ao primeiro SDD (ordem numérica) que o cita. */
async function extractRequirements(): Promise<RequirementLocation[]> {
  const files = readdirSync(SDD_DIR).filter((f) => f.endsWith('.md')).sort();
  const owner = new Map<string, string>();
  for (const file of files) {
    const text = await readFile(path.join(SDD_DIR, file), 'utf8');
    for (const id of new Set(text.match(ID_RE) ?? [])) {
      if (!owner.has(id)) owner.set(id, file);
    }
  }
  return [...owner.entries()].map(([id, sddFile]) => ({ id, sddFile }));
}

async function extractTestedIds(): Promise<Set<string>> {
  const testFiles = walk(path.join(REPO_ROOT, 'packages'), (f) => f.endsWith('.test.ts') || f.endsWith('.test.tsx'));
  const tested = new Set<string>();
  for (const file of testFiles) {
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(TEST_CALL_RE)) {
      const title = match[2] ?? '';
      for (const id of title.match(ID_RE) ?? []) tested.add(id);
    }
  }
  return tested;
}

function moduleOf(id: string): string {
  return /^R(?:F|NF)-([A-Z]+)-\d+$/.exec(id)?.[1] ?? '';
}

/** `null` = sempre exigido · string = caminho que precisa existir · `undefined` = pendente (prefixo desconhecido). */
function gatePathFor(id: string): string | null | undefined {
  if (id in ID_GATE_OVERRIDE) return ID_GATE_OVERRIDE[id];
  const mod = moduleOf(id);
  if (mod === 'GEN') return GEN_GATE[id];
  return PREFIX_GATE[mod];
}

type Status = 'covered' | 'missing' | 'pending' | 'deferred';

function statusOf(id: string, tested: ReadonlySet<string>): Status {
  if (id in DEFERRED) return 'deferred';
  const gate = gatePathFor(id);
  const enforced = gate === null || (typeof gate === 'string' && existsSync(path.join(REPO_ROOT, gate)));
  if (!enforced) return 'pending';
  return tested.has(id) ? 'covered' : 'missing';
}

async function main(): Promise<void> {
  const requirements = await extractRequirements();
  const tested = await extractTestedIds();

  const bySdd = new Map<string, { covered: string[]; missing: string[]; pending: string[]; deferred: string[] }>();
  for (const { id, sddFile } of requirements) {
    const entry = bySdd.get(sddFile) ?? { covered: [], missing: [], pending: [], deferred: [] };
    entry[statusOf(id, tested)].push(id);
    bySdd.set(sddFile, entry);
  }

  console.log('Rastreabilidade RF-*/RNF-* — specs × testes (RF-TST-3)\n');

  let totalMissing = 0;
  let totalCovered = 0;
  let totalPending = 0;
  let totalDeferred = 0;

  for (const [sddFile, entry] of [...bySdd.entries()].sort()) {
    const total = entry.covered.length + entry.missing.length + entry.pending.length + entry.deferred.length;
    const parts = [
      `${entry.covered.length} cobertos`,
      entry.missing.length > 0 ? `${entry.missing.length} FALTANDO` : undefined,
      entry.pending.length > 0 ? `${entry.pending.length} pendentes` : undefined,
      entry.deferred.length > 0 ? `${entry.deferred.length} adiados` : undefined,
    ].filter(Boolean);
    console.log(`  ${sddFile} — ${total} requisitos — ${parts.join(', ')}`);
    if (entry.missing.length > 0) {
      console.log(`      faltando: ${entry.missing.sort().join(', ')}`);
    }
    totalCovered += entry.covered.length;
    totalMissing += entry.missing.length;
    totalPending += entry.pending.length;
    totalDeferred += entry.deferred.length;
  }

  console.log('');
  console.log(`Cobertos: ${totalCovered}  ·  Faltando: ${totalMissing}  ·  Pendentes (fase futura): ${totalPending}  ·  Adiados: ${totalDeferred}`);

  if (totalDeferred > 0) {
    console.log('\nAdiados (motivo):');
    for (const [id, reason] of Object.entries(DEFERRED)) {
      console.log(`  ${id}: ${reason}`);
    }
  }

  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    totals: { covered: totalCovered, missing: totalMissing, pending: totalPending, deferred: totalDeferred },
    deferredReasons: DEFERRED,
    bySdd: Object.fromEntries(
      [...bySdd.entries()].map(([sddFile, entry]) => [
        sddFile,
        {
          covered: entry.covered.sort(),
          missing: entry.missing.sort(),
          pending: entry.pending.sort(),
          deferred: entry.deferred.sort(),
        },
      ]),
    ),
  };
  await writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`\nRelatório completo em ${path.relative(REPO_ROOT, REPORT_PATH)}`);

  if (totalMissing > 0) {
    console.error(`\nFALHA: ${totalMissing} requisito(s) exigido(s) sem teste que nomeie o ID.`);
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
