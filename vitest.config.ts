import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.{ts,tsx}'],
    // `environmentMatchGlobs` não existe mais no Vitest 4 — só `web` precisa de DOM, mas jsdom
    // como ambiente único e global é inofensivo para os outros pacotes (nenhum teste depende de
    // `window`/`document` estarem ausentes) e evita workspaces/projetos separados por pacote.
    environment: 'jsdom',
    setupFiles: ['packages/web/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
      exclude: [
        '**/*.d.ts',
        // Único arquivo que importa `electron` de verdade — roda só dentro do binário do
        // Electron (ver o comentário no topo do próprio arquivo). Verificado por leitura de
        // texto em packages/desktop/test/main-config.test.ts, não por import direto.
        'packages/desktop/src/main/index.ts',
        // Bridge de exemplo só para `vite` fora do Electron — nunca entra no build de produção
        // (ver o comentário no topo do próprio arquivo).
        'packages/web/src/mock-bridge.ts',
        // Bootstrap de 3 linhas (createRoot + render) — nada para uma unidade exercitar.
        'packages/web/src/main.tsx',
      ],
      // SDD-12 (metas de qualidade): cobertura de LINHAS — @metar/core >= 95 %; demais
      // pacotes >= 80 %. A spec não define meta de branches/functions/statements, só linhas;
      // o limiar global anterior (95/95/88/95 para tudo) era mais estrito que o próprio SDD-12
      // pedia. Confirmado empiricamente que o Vitest 4 aplica limiares por glob (chave = padrão
      // de arquivo, valor = limiar só para esses arquivos) — a entrada sem chave de glob é o
      // limiar padrão para o que não bater em nenhum glob.
      thresholds: {
        'packages/core/src/**': { lines: 95 },
        'packages/airports/src/**': { lines: 80 },
        'packages/gateway/src/**': { lines: 80 },
        'packages/viewmodel/src/**': { lines: 80 },
        'packages/desktop/src/**': { lines: 80 },
        'packages/web/src/**': { lines: 80 },
      },
    },
  },
});
