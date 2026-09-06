/**
 * Pós-build (RF-PKG): escreve, em cada `packages-out/<pacote>/`, um `package.json` com "main"
 * apontando para o `.js` compilado — o original em `packages/<pacote>/package.json` aponta para
 * `./src/index.ts` de propósito (é o que faz o modo dev funcionar via apaga-tipos nativo do
 * Node). O node_modules empacotado usa só a cópia daqui; `packages/<pacote>/package.json` nunca
 * é tocado. Ver electron-builder.yml para o porquê de precisar de `.js` dentro de node_modules.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const PACKAGES = ['core', 'airports', 'gateway', 'viewmodel'];

async function main(): Promise<void> {
  for (const name of PACKAGES) {
    const srcPkgPath = path.join(REPO_ROOT, 'packages', name, 'package.json');
    const outDir = path.join(REPO_ROOT, 'packages-out', name);
    const pkg = JSON.parse(await readFile(srcPkgPath, 'utf8')) as Record<string, unknown>;

    pkg.main = './src/index.js';
    if (typeof pkg.types !== 'undefined') delete pkg.types; // não há .d.ts no build de produção
    if (typeof pkg.exports === 'object' && pkg.exports !== null) {
      pkg.exports = Object.fromEntries(
        Object.entries(pkg.exports as Record<string, string>).map(([key, value]) => [
          key,
          value.replace(/\.ts$/, '.js'),
        ]),
      );
    }

    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    console.log(`packages-out/${name}/package.json — main: ${pkg.main as string}`);
  }

  // RF-PKG-11 — data do build, mostrada na tela "Sobre" (main/index.ts lê este arquivo; em dev,
  // ele não existe e o status cai para "desconhecida").
  const desktopOutDir = path.join(REPO_ROOT, 'packages-out', 'desktop');
  await mkdir(desktopOutDir, { recursive: true });
  await writeFile(path.join(desktopOutDir, 'build-info.json'), `${JSON.stringify({ buildDateUtc: new Date().toISOString() })}\n`, 'utf8');
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
