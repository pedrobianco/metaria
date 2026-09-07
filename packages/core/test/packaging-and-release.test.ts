/**
 * SDD-13 (RNF-REP-6) / SDD-14 (empacotamento) / SDD-15 (release) — requisitos verificáveis lendo
 * arquivo (electron-builder.yml, package.json, workflows, README, CHANGELOG), no mesmo espírito
 * de packages/core/test/meta.test.ts para o ci.yml, mais as funções puras dos scripts de
 * empacotamento/release (testáveis sem precisar de um `.exe` real — RNF-TST-1).
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkSizes } from '../../../scripts/check-package-size.ts';
import { buildReleaseNotes, extractChangelogSection, SMARTSCREEN_NOTICE } from '../../../scripts/build-release-notes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function read(relPath: string): string {
  return readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

describe('SDD-13 — dependências do empacotamento', () => {
  it('RNF-REP-6: electron e electron-builder são devDependencies só da raiz — nenhum pacote de domínio depende deles', () => {
    const rootPkg = JSON.parse(read('package.json')) as { devDependencies: Record<string, string> };
    expect(rootPkg.devDependencies.electron).toBeDefined();
    expect(rootPkg.devDependencies['electron-builder']).toBeDefined();

    for (const name of ['core', 'airports', 'gateway', 'viewmodel', 'desktop', 'web']) {
      const pkg = JSON.parse(read(`packages/${name}/package.json`)) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      for (const deps of [pkg.dependencies, pkg.devDependencies]) {
        if (deps === undefined) continue;
        expect(Object.keys(deps), `packages/${name}/package.json`).not.toContain('electron');
        expect(Object.keys(deps), `packages/${name}/package.json`).not.toContain('electron-builder');
      }
    }
  });
});

describe('SDD-14 — electron-builder.yml', () => {
  const builderYml = () => read('electron-builder.yml');

  it('RF-PKG-1 / RF-PKG-2: gera os dois alvos, NSIS (instalador) e portable (portátil)', () => {
    const text = builderYml();
    expect(text).toMatch(/target:\s*nsis/);
    expect(text).toMatch(/target:\s*portable/);
  });

  /**
   * O padrão do electron-builder é "Metaria Setup 0.1.0.exe" / "Metaria 0.1.0.exe" — com espaços
   * e sem o sufixo -portable. Não bate com a spec nem com os globs do release.yml, que anexariam
   * zero artefatos à release. Só apareceu ao rodar build:win de verdade.
   */
  it('RF-PKG-1 / RF-PKG-2 / CA-PKG-1: os nomes dos artefatos são os da spec, não os padrões do electron-builder', () => {
    const text = builderYml();
    expect(text).toContain('artifactName: ${productName}-Setup-${version}.${ext}');
    expect(text).toContain('artifactName: ${productName}-${version}-portable.${ext}');

    // Os globs que publicam a release precisam casar com esses nomes.
    const release = read('.github/workflows/release.yml');
    expect(release).toContain('Metaria-Setup-*.exe');
    expect(release).toContain('Metaria-*-portable.exe');
  });

  it('RF-PKG-3: o portable não redefine diretório de dados — mesmo userData do instalado', () => {
    expect(builderYml()).not.toMatch(/\b(unpackDirName|dirName)\s*:/);
  });

  it('RF-PKG-4: dist/ (saída do electron-builder) é ignorado pelo git', () => {
    expect(read('.gitignore')).toContain('dist/');
  });

  it('RF-PKG-5: o índice de aeroportos vai embarcado via extraResources', () => {
    const text = builderYml();
    expect(text).toContain('extraResources');
    expect(text).toContain('data/airports.index.json');
  });

  it('RF-PKG-6: instalação por usuário, sem prompt de UAC', () => {
    expect(builderYml()).toMatch(/perMachine:\s*false/);
  });

  it('RF-PKG-9: nenhum certificado de assinatura de código commitado (DEC-7 — v1 sem assinatura)', () => {
    const text = builderYml();
    expect(text).not.toContain('certificatePassword:');
    expect(text).not.toMatch(/certificateFile:\s*['"]?[^$\n]/); // se algum dia existir, só via variável de ambiente
  });

  it('RF-PKG-12: release por tag v* — ver .github/workflows/release.yml (SDD-15)', () => {
    expect(existsSync(path.join(REPO_ROOT, '.github/workflows/release.yml'))).toBe(true);
    expect(read('.github/workflows/release.yml')).toMatch(/tags:\s*\[\s*['"]v\*['"]/);
  });

  it('RNF-PKG-1: build de produção exclui testes e mapas de fonte — nenhum sourcemap habilitado no vite', () => {
    expect(builderYml()).toContain('!**/*.test.ts');
    expect(read('packages/web/vite.config.ts')).not.toMatch(/sourcemap:\s*true/);
  });
});

describe('SDD-14 — RF-PKG-7: ícone próprio, todos os tamanhos', () => {
  const ICON_PATH = path.join(REPO_ROOT, 'build', 'icon.ico');

  it('build/icon.ico existe e é referenciado pelo electron-builder', () => {
    expect(existsSync(ICON_PATH)).toBe(true);
    expect(read('electron-builder.yml')).toContain('icon: build/icon.ico');
  });

  it('contém múltiplos tamanhos entre 16 e 256 px (cabeçalho ICONDIR)', () => {
    const buf = readFileSync(ICON_PATH);
    expect(buf.readUInt16LE(0)).toBe(0); // reserved
    expect(buf.readUInt16LE(2)).toBe(1); // tipo 1 = ícone
    const count = buf.readUInt16LE(4);
    expect(count).toBeGreaterThanOrEqual(5);

    const widths = Array.from({ length: count }, (_, i) => {
      const entryOffset = 6 + i * 16;
      const w = buf.readUInt8(entryOffset);
      return w === 0 ? 256 : w; // 0 no byte de largura = 256 px, convenção do formato ICO
    }).sort((a, b) => a - b);
    expect(widths[0]).toBeLessThanOrEqual(16);
    expect(widths[widths.length - 1]).toBeGreaterThanOrEqual(256);
  });
});

describe('SDD-14 — RF-PKG-8: aviso do SmartScreen documentado (DEC-7), não escondido', () => {
  it('README.md documenta o aviso', () => {
    expect(read('README.md')).toMatch(/SmartScreen/);
  });

  it('a tela "Sobre" também mostra o aviso, em todo idioma', () => {
    for (const locale of ['en', 'es', 'pt-BR', 'pt-PT']) {
      expect(read(`packages/web/src/i18n/${locale}.ts`)).toMatch(/SmartScreen/);
    }
    expect(read('packages/web/src/components/AboutPanel.tsx')).toContain('aboutSmartScreen');
  });
});

describe('SDD-14 / SDD-15 — RNF-PKG-2 / RNF-REL-2: tamanho dos artefatos (função pura, sem precisar de .exe real)', () => {
  const MB = 1024 * 1024;

  it('dentro dos limites (≤150 MB instalador/portátil, ≤400 MB instalado) e sem baseline: ok', () => {
    const result = checkSizes({ installerBytes: 100 * MB, portableBytes: 100 * MB, unpackedBytes: 350 * MB });
    expect(result).toEqual({ ok: true, issues: [] });
  });

  it('instalador acima de 150 MB falha, mesmo sem baseline', () => {
    const result = checkSizes({ installerBytes: 160 * MB, portableBytes: 100 * MB, unpackedBytes: 350 * MB });
    expect(result.ok).toBe(false);
    expect(result.issues[0]).toContain('instalador');
  });

  it('app instalado acima de 400 MB falha', () => {
    const result = checkSizes({ installerBytes: 100 * MB, portableBytes: 100 * MB, unpackedBytes: 420 * MB });
    expect(result.ok).toBe(false);
    expect(result.issues.join()).toContain('instalado');
  });

  it('regressão de mais de 20% sobre a baseline falha, mesmo dentro do limite absoluto', () => {
    const baseline = { installerBytes: 100 * MB, portableBytes: 100 * MB, unpackedBytes: 300 * MB, recordedAt: '2026-09-06T00:00:00.000Z' };
    const result = checkSizes({ installerBytes: 125 * MB, portableBytes: 100 * MB, unpackedBytes: 300 * MB }, baseline);
    expect(result.ok).toBe(false);
    expect(result.issues.join()).toContain('regride mais de 20%');
  });

  it('dentro de 20% da baseline: ok', () => {
    const baseline = { installerBytes: 100 * MB, portableBytes: 100 * MB, unpackedBytes: 300 * MB, recordedAt: '2026-09-06T00:00:00.000Z' };
    const result = checkSizes({ installerBytes: 115 * MB, portableBytes: 100 * MB, unpackedBytes: 300 * MB }, baseline);
    expect(result.ok).toBe(true);
  });
});

describe('SDD-15 — CHANGELOG.md e versionamento', () => {
  it('RF-REL-1: package.json declara uma versão SemVer — fonte única', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('RF-REL-2: enquanto a v1 não sai, a versão fica em 0.x', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string };
    expect(pkg.version.startsWith('0.')).toBe(true);
  });

  it('RF-REL-3: CHANGELOG.md existe, no formato Keep a Changelog (seção "Adicionado")', () => {
    const text = read('CHANGELOG.md');
    expect(text).toContain('# Changelog');
    expect(text).toMatch(/###?\s*Adicionado/);
  });

  it('RF-REL-4: a entrada da versão cita ao menos um ID de requisito, para amarrar a release ao SDD', () => {
    const text = read('CHANGELOG.md');
    expect(text).toMatch(/\bR(?:F|NF)-[A-Z]+-\d+\b/);
  });
});

describe('SDD-15 — release.yml', () => {
  const releaseYml = () => read('.github/workflows/release.yml');

  it('RF-REL-6: confere a tag contra a versão do package.json antes de compilar', () => {
    const text = releaseYml();
    expect(text).toContain('package.json');
    expect(text).toMatch(/tag.*!=.*pkg|pkg.*!=.*tag/);
  });

  it('RF-REL-7: roda em windows-latest — o alvo é o .exe', () => {
    expect(releaseYml()).toMatch(/runs-on:\s*windows-latest/);
  });

  it('RF-REL-8 / RNF-PKG-3: ordem — checkout, setup-node, npm ci, typecheck, test, build:win, checksums, gh-release', () => {
    const text = releaseYml();
    const order = ['actions/checkout', 'actions/setup-node', 'npm ci', 'npm run typecheck', 'npm test', 'npm run build:win', 'sha256sum', 'action-gh-release'];
    let cursor = 0;
    for (const step of order) {
      const idx = text.indexOf(step, cursor);
      expect(idx, `esperava "${step}" depois da posição ${cursor}`).toBeGreaterThanOrEqual(0);
      cursor = idx + step.length;
    }
  });

  it('RF-REL-9: a suíte de testes roda de novo na release (não confia só no CI do commit)', () => {
    expect(releaseYml()).toContain('npm test');
  });

  /**
   * O índice é gitignorado (data/*.index.json) mas vai embarcado como extraResources. Sem gerar
   * antes de empacotar, o .exe sai sem índice e não resolve aeroporto nenhum — falha que só
   * apareceria com o app instalado na mão, nunca no build.
   */
  it('RF-PKG-5: o índice de aeroportos é gerado antes de empacotar, já que não está versionado', () => {
    const text = releaseYml();
    const generate = text.indexOf('build-airport-index');
    const pack = text.indexOf('build:win');
    expect(generate, 'release.yml gera o índice').toBeGreaterThanOrEqual(0);
    expect(generate).toBeLessThan(pack);

    // A premissa do teste: se um dia o índice passar a ser versionado, isto aqui deixa de fazer
    // sentido e deve ser revisto junto.
    expect(read('.gitignore')).toContain('data/*.index.json');
    expect(read('electron-builder.yml')).toContain('data/airports.index.json');
  });

  it('RF-REL-10: os três artefatos são anexados à release', () => {
    const text = releaseYml();
    expect(text).toContain('Metaria-Setup-*.exe');
    expect(text).toContain('Metaria-*-portable.exe');
    expect(text).toContain('SHA256SUMS.txt');
  });

  /**
   * Rodando numa tag, o electron-builder tenta publicar a release sozinho e falha pedindo
   * GH_TOKEN — depois de já ter construído os dois .exe. Quem publica aqui é o
   * softprops/action-gh-release (RF-REL-10/RF-REL-13), com o corpo montado por
   * scripts/build-release-notes.ts; `build:win` só constrói.
   */
  it('RF-REL-10: build:win nunca publica sozinho — publicação é do action-gh-release', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['build:win']).toContain('--publish never');
  });

  it('RF-REL-12: pre-release quando a tag contém -rc/-beta/-alpha', () => {
    expect(releaseYml()).toMatch(/prerelease:.*-rc.*-beta.*-alpha/);
  });

  it('RF-REL-13: a release é publicada automaticamente quando o job passa', () => {
    expect(releaseYml()).toMatch(/draft:\s*false/);
  });

  /**
   * Sem rascunho, não há revisão humana entre o build e a exposição pública — estes portões
   * passam a ser a única rede. Se algum sair daqui, RF-REL-13 precisa voltar a ser rascunho.
   */
  it('RF-REL-10: publicar sem os binários falha o job em vez de sair release vazia', () => {
    const text = releaseYml();
    expect(text).toMatch(/fail_on_unmatched_files:\s*true/);
    expect(text).toContain('test -s release-notes.md'); // notas vazias reprovam antes de publicar
    expect(text).toContain('check-package-size'); // RNF-PKG-2
    expect(text).toContain('npm test'); // RF-REL-9
  });

  it('RF-REL-14: permissão contents: write só no job de release', () => {
    expect(releaseYml()).toMatch(/permissions:\s*\n\s*contents:\s*write/);
  });

  it('RNF-REL-1: nenhum segredo commitado — usa o GITHUB_TOKEN padrão, sem PAT nem secrets.* customizado', () => {
    const text = releaseYml();
    expect(text).not.toMatch(/secrets\.[A-Z_]+/);
  });

  it('RNF-REL-2: o job de release confere o tamanho dos artefatos (RNF-PKG-2)', () => {
    expect(releaseYml()).toContain('check-package-size');
  });
});

describe('SDD-15 — RF-REL-11: corpo da release (changelog + checksums + SmartScreen)', () => {
  const CHANGELOG = [
    '# Changelog',
    '',
    '## [Não lançado]',
    '',
    '### Adicionado',
    '- coisa nova (RF-XX-1)',
    '',
    '## [0.1.0] — 2026-09-05',
    '',
    'Conteúdo antigo.',
    '',
  ].join('\n');

  it('extractChangelogSection pega só a seção da versão pedida', () => {
    expect(extractChangelogSection(CHANGELOG, 'Não lançado')).toContain('coisa nova');
    expect(extractChangelogSection(CHANGELOG, 'Não lançado')).not.toContain('Conteúdo antigo');
  });

  it('versão inexistente devolve string vazia, sem lançar', () => {
    expect(extractChangelogSection(CHANGELOG, '9.9.9')).toBe('');
  });

  it('buildReleaseNotes junta a seção do changelog, os checksums e o aviso do SmartScreen', () => {
    const notes = buildReleaseNotes({ changelog: CHANGELOG, version: 'Não lançado', checksums: 'abc123  Metaria-Setup-0.1.0.exe' });
    expect(notes).toContain('coisa nova');
    expect(notes).toContain('abc123');
    expect(notes).toContain(SMARTSCREEN_NOTICE);
  });

  it('os checksums saem numa cerca de código limpa, sem linha em branco sobrando', () => {
    const notes = buildReleaseNotes({ changelog: CHANGELOG, version: '0.1.0', checksums: '  abc123  Metaria.exe\n' });
    expect(notes).toContain('```\nabc123  Metaria.exe\n```');
  });
});

describe('SDD-11 — RNF-UI-5: todos os assets são locais, nenhuma referência a CDN', () => {
  it('index.html e styles.css não referenciam nenhum host externo', () => {
    const html = read('packages/web/index.html');
    const css = read('packages/web/src/styles.css');
    expect(html).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/https?:\/\//);
  });
});
