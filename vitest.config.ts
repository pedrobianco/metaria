import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      // SDD-12 (metas de qualidade): @metar/core >= 95 %; demais pacotes >= 80 %. O limiar
      // abaixo é único para o repositório inteiro — não diferencia por pacote ainda. Tentei
      // limiares por glob (chave = padrão do pacote), mas não consegui confirmar rápido se o
      // vitest realmente aplica cada um por pacote ou se cai num fallback silencioso; prefiro
      // um limiar simples que comprovadamente funciona a um granular que pode não estar
      // pegando nada. Ver HANDOFF.md.
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 88,
        statements: 95,
      },
    },
  },
});
