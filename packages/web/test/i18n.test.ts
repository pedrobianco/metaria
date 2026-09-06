/** SDD-00 / SDD-11 — traduções (RNF-GEN-7, RNF-UI-1): pt-BR é o padrão; nenhuma tela deveria
 * ter uma string que não venha de um arquivo de tradução — o proxy verificável aqui é que todo
 * idioma exporta exatamente o mesmo conjunto de chaves que o pt-BR (fonte única). */

import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, stringsFor } from '../src/i18n/index.ts';

describe('SDD-00 / SDD-11 — i18n', () => {
  it('RNF-GEN-7: pt-BR é o idioma padrão', () => {
    expect(DEFAULT_LOCALE).toBe('pt-BR');
    expect(stringsFor(undefined)).toBe(LOCALES['pt-BR']);
  });

  it('RNF-UI-1: en (en-US) está disponível como alternativa ao pt-BR', () => {
    expect(LOCALES.en).toBeDefined();
    expect(stringsFor('en')).toBe(LOCALES.en);
  });

  it('locale desconhecido cai para o padrão em vez de lançar ou devolver undefined', () => {
    expect(stringsFor('fr')).toBe(LOCALES['pt-BR']);
    expect(stringsFor('')).toBe(LOCALES['pt-BR']);
  });

  it('RNF-GEN-7: todo idioma traduz exatamente o mesmo conjunto de strings que o pt-BR — fonte única', () => {
    const keys = Object.keys(LOCALES['pt-BR']).sort();
    for (const locale of Object.keys(LOCALES)) {
      expect(Object.keys(LOCALES[locale as keyof typeof LOCALES]).sort(), `idioma ${locale}`).toEqual(keys);
    }
  });

  it('cada idioma tem um rótulo próprio para o seletor em Configurações', () => {
    for (const locale of Object.keys(LOCALES)) {
      expect(LOCALE_LABELS[locale as keyof typeof LOCALE_LABELS].length).toBeGreaterThan(0);
    }
  });

  it('RF-UI-6: crosswindSideOf existe e menciona o valor em kt em todo idioma', () => {
    for (const locale of Object.keys(LOCALES)) {
      const text = LOCALES[locale as keyof typeof LOCALES].crosswindSideOf(9, 'x');
      expect(text).toContain('9');
    }
  });

  it('RF-REL-15: updateAvailable existe e menciona a versão em todo idioma', () => {
    for (const locale of Object.keys(LOCALES)) {
      const text = LOCALES[locale as keyof typeof LOCALES].updateAvailable('9.9.9');
      expect(text).toContain('9.9.9');
    }
  });
});
