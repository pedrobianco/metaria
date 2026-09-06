/**
 * SDD-12 / SDD-13 / SDD-15 — requisitos de processo e de repositório que não
 * são comportamento do parser, mas ainda são verificáveis lendo arquivo
 * (package.json, tsconfig, workflow de CI). Vivem em `packages/core/test`
 * porque é o único pacote que o vitest.config.ts inclui hoje — não porque
 * sejam sobre o `core` especificamente.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function read(relPath: string): string {
  return readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

describe('SDD-13 — estrutura do repositório', () => {
  it('RNF-REP-2: @metar/core não tem dependências de runtime', () => {
    const pkg = JSON.parse(read('packages/core/package.json')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies).toEqual({});
  });

  it('RNF-REP-3: TypeScript em strict, noUncheckedIndexedAccess e exactOptionalPropertyTypes', () => {
    const tsconfig = JSON.parse(read('tsconfig.base.json')) as {
      compilerOptions: Record<string, unknown>;
    };
    expect(tsconfig.compilerOptions.strict).toBe(true);
    expect(tsconfig.compilerOptions.noUncheckedIndexedAccess).toBe(true);
    expect(tsconfig.compilerOptions.exactOptionalPropertyTypes).toBe(true);
  });
});

describe('SDD-12 — infraestrutura de testes', () => {
  it('RF-TST-1: script de coleta do corpus real existe', () => {
    expect(existsSync(path.join(REPO_ROOT, 'scripts/fetch-corpus.ts'))).toBe(true);
  });

  it('RF-TST-2: os 50 casos obrigatórios estão presentes em readers.test.ts', () => {
    const text = read('packages/core/test/readers.test.ts');
    const count = (text.match(/\bit(?:\.each\([^)]*\))?\s*\(/g) ?? []).length;
    expect(count).toBeGreaterThanOrEqual(50);
  });

  it('RF-TST-3: script de rastreabilidade existe e está registrado no package.json', () => {
    expect(existsSync(path.join(REPO_ROOT, 'scripts/check-traceability.ts'))).toBe(true);
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['check-traceability']).toBe('node scripts/check-traceability.ts');
  });

  it('RF-TST-4: o CI roda a rastreabilidade e publica o relatório como artefato', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('check-traceability');
    expect(ci).toContain('upload-artifact');
    expect(ci).toContain('traceability.json');
  });

  it('RNF-TST-1: nenhum arquivo de teste do core chama rede diretamente', () => {
    const testDir = path.join(REPO_ROOT, 'packages', 'core', 'test');
    for (const file of readdirSync(testDir)) {
      if (!file.endsWith('.test.ts')) continue;
      const text = readFileSync(path.join(testDir, file), 'utf8');
      expect(text).not.toMatch(/\bfetch\s*\(/);
      expect(text).not.toMatch(/https?:\/\//);
    }
  });
});

describe('SDD-15 — workflow de CI', () => {
  const ci = () => read('.github/workflows/ci.yml');

  it('RF-CI-1: roda em ubuntu-latest nesta fase (core puro; windows-latest entra na F11)', () => {
    expect(ci()).toMatch(/runs-on:\s*ubuntu-latest/);
  });

  it('RF-CI-2: checkout, setup-node, npm ci, typecheck e coverage nessa ordem', () => {
    const text = ci();
    const order = ['actions/checkout', 'actions/setup-node', 'npm ci', 'npm run typecheck', 'npm run coverage'];
    let cursor = 0;
    for (const step of order) {
      const idx = text.indexOf(step, cursor);
      expect(idx, `esperava "${step}" depois da posição ${cursor}`).toBeGreaterThanOrEqual(0);
      cursor = idx + step.length;
    }
  });

  it('RF-CI-3: Node com cache npm, e o gate de rastreabilidade fazem parte do workflow', () => {
    const text = ci();
    expect(text).toMatch(/node-version:\s*24/);
    expect(text).toContain('cache: npm');
    expect(text).toContain('check-traceability');
    // O gate de corpus real (0 exceções em LENIENT, <0,5% não reconhecidos)
    // roda só localmente: o corpus é gitignorado (fixtures/corpus/*.txt,
    // RNF-TST-2) e RNF-CI-1 proíbe o CI de acessar rede além do npm — hoje
    // não há como ligar as duas coisas sem infringir uma delas. Precisa de
    // um mecanismo de cache (ex.: actions/cache) para fechar essa lacuna;
    // ver HANDOFF.md.
  });

  it('RF-CI-4: concurrency cancela o push anterior', () => {
    const text = ci();
    expect(text).toContain('cancel-in-progress: true');
    expect(text).toMatch(/group:\s*ci-\$\{\{\s*github\.ref\s*\}\}/);
  });

  it('RF-CI-5: permissões mínimas (contents: read)', () => {
    expect(ci()).toMatch(/permissions:\s+contents:\s*read/);
  });

  it('RNF-CI-1: nenhum passo do workflow fala com a rede além do registro npm', () => {
    const text = ci();
    const networkish = text.match(/https?:\/\/(?!registry\.npmjs\.org)\S+/g) ?? [];
    expect(networkish).toEqual([]);
  });

  /**
   * O CI rodava Node 20 e explodia com ERR_UNKNOWN_FILE_EXTENSION em `node scripts/*.ts`: o
   * apaga-tipos nativo só existe a partir do Node 22.6 (sem flag do 22.18/23.6 em diante). Ficou
   * latente porque o passo de rastreabilidade nunca era alcançado — a cobertura falhava antes.
   */
  it('RNF-CI-3: a versão do Node nos workflows não é menor que o piso de engines, e suporta apaga-tipos nativo', () => {
    const pkg = JSON.parse(read('package.json')) as { engines: { node: string } };
    const enginesFloor = Number(/(\d+)/.exec(pkg.engines.node)?.[1]);
    expect(enginesFloor).toBeGreaterThanOrEqual(24); // roda .ts direto, sem flag

    for (const workflow of ['.github/workflows/ci.yml', '.github/workflows/release.yml']) {
      const version = /node-version:\s*(\d+)/.exec(read(workflow))?.[1];
      expect(version, `${workflow} declara node-version`).toBeDefined();
      expect(Number(version), workflow).toBeGreaterThanOrEqual(enginesFloor);
    }
  });

  it('RNF-CI-3: todo script chamado por npm run que é .ts roda em um Node que sabe apagar tipos', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    const tsScripts = Object.entries(pkg.scripts).filter(([, cmd]) => /^node\s+\S+\.ts\b/.test(cmd));
    expect(tsScripts.length).toBeGreaterThan(0); // se um dia deixar de existir, o requisito some junto

    // Os workflows são a única execução automatizada desses scripts; a checagem de versão acima
    // é o que garante que eles rodam. Aqui só amarramos que o arquivo citado existe de verdade.
    for (const [name, cmd] of tsScripts) {
      const scriptPath = /^node\s+(\S+\.ts)/.exec(cmd)?.[1] ?? '';
      expect(existsSync(path.join(REPO_ROOT, scriptPath)), `${name} → ${scriptPath}`).toBe(true);
    }
  });
});
