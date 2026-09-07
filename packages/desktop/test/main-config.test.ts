/**
 * SDD-10 — segurança da janela e ciclo de vida. `main/index.ts` importa `electron` de verdade e
 * só roda dentro do binário do Electron (ver o comentário no topo do próprio arquivo) — por isso,
 * como já é o padrão em packages/core/test/meta.test.ts para o ci.yml, estes requisitos são
 * verificados lendo o arquivo como texto, não importando-o.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function read(relPath: string): string {
  return readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

const main = () => read('packages/desktop/src/main/index.ts');
const preload = () => read('packages/desktop/src/preload/index.cjs');

describe('SDD-10 — segurança da janela', () => {
  it('RNF-IPC-1: contextIsolation true', () => {
    expect(main()).toMatch(/contextIsolation:\s*true/);
  });

  it('RNF-IPC-2: nodeIntegration false', () => {
    expect(main()).toMatch(/nodeIntegration:\s*false/);
  });

  it('RNF-IPC-3: sandbox true', () => {
    expect(main()).toMatch(/sandbox:\s*true/);
  });

  it('RNF-IPC-4: CSP restritiva, sem unsafe-eval e sem CDN no cabeçalho do renderer', () => {
    const text = main();
    expect(text).toContain('Content-Security-Policy');
    const cspLine = text.split('\n').find((l) => l.includes("'Content-Security-Policy':"));
    expect(cspLine).toContain("default-src 'self'");
    expect(cspLine).not.toContain('unsafe-eval');
    expect(cspLine).not.toMatch(/https?:\/\//);
  });

  it('RNF-IPC-5: setWindowOpenHandler nega por padrão; só abre para a lista de atribuição via shell.openExternal', () => {
    const text = main();
    expect(text).toContain('setWindowOpenHandler');
    expect(text).toMatch(/action:\s*'deny'/);
    expect(text).toContain('shell.openExternal');
    expect(text).toContain('ALLOWED_EXTERNAL_HOSTS');
  });

  it('RNF-IPC-6: will-navigate bloqueia navegação para fora do app', () => {
    const text = main();
    expect(text).toContain("on('will-navigate'");
    expect(text).toContain('event.preventDefault()');
  });

  it('RNF-IPC-7: em produção carrega de file:// (loadFile), não de um servidor', () => {
    expect(main()).toContain('loadFile');
  });
});

describe('SDD-10 — ciclo de vida', () => {
  it('RF-IPC-12: instância única — requestSingleInstanceLock e foco na segunda instância', () => {
    const text = main();
    expect(text).toContain('requestSingleInstanceLock');
    expect(text).toContain("on('second-instance'");
    expect(text).toMatch(/win\.focus\(\)/);
  });

  it('RF-IPC-13: posição/tamanho da janela restaurados e validados contra os monitores atuais', () => {
    const text = main();
    expect(text).toContain('windowStateStore.get(displays)');
    expect(text).toContain('fitsAnyDisplay');
  });
});

describe('SDD-10 — contrato IPC exposto ao renderer', () => {
  it('RF-IPC-2 / RF-IPC-3 / CA-IPC-1: o preload expõe só `window.metar`, com os 7 métodos do contrato, via contextBridge', () => {
    const text = preload();
    const exposeCalls = text.match(/exposeInMainWorld\(/g) ?? [];
    expect(exposeCalls).toHaveLength(1);
    expect(text).toMatch(/exposeInMainWorld\(\s*'metar'/);
    for (const method of ['searchAirports', 'getReport', 'getRawReport', 'getStatus', 'getSettings', 'setSettings', 'downloadUpdate']) {
      expect(text).toContain(`${method}:`);
    }
  });

  /**
   * RF-REL-19 — o renderer não manda URL nenhuma: se um dia `downloadUpdate` passar a aceitar
   * argumento, uma página comprometida no renderer poderia mandar o main baixar e abrir qualquer
   * binário. O canal é sem parâmetro de propósito.
   */
  it('RF-REL-19: o canal de atualização não aceita argumento do renderer', () => {
    expect(preload()).toContain('downloadUpdate: () => invoke(IPC_CHANNELS.downloadUpdate)');
    expect(main()).toContain('wrap(() => downloadAndOpenUpdate())');
  });

  it('RF-REL-21: o app se fecha depois de abrir o instalador, para o NSIS poder substituir os arquivos', () => {
    const text = main();
    expect(text).toContain('shell.openPath');
    expect(text).toMatch(/app\.quit\(\)/);
  });

  it('RF-IPC-5: o preload nunca deixa uma exceção crua atravessar — reconstitui IpcError a partir do payload', () => {
    const text = preload();
    expect(text).toContain('isErrorPayload');
    expect(text).toContain('new IpcError(result.error.code, result.error.message)');
  });

  it('RF-IPC-5: o main nunca devolve uma exceção crua ao handler IPC — sempre { error }', () => {
    const text = main();
    expect(text).toMatch(/catch\s*\(err\)\s*\{\s*return\s*\{\s*error:\s*toErrorPayload\(err\)\s*\}/);
  });
});

describe('SDD-10 — RNF-UI-4: tema também no nível nativo do Electron', () => {
  it('nativeTheme.themeSource segue as configurações no startup e em cada troca de tema', () => {
    const text = main();
    expect(text).toContain('nativeTheme.themeSource');
    expect(text).toContain('applyNativeTheme((await settingsStore.get()).theme)'); // startup
    expect(text).toContain('applyNativeTheme(settings.theme)'); // settings:set
  });
});
