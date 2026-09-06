import { describe, expect, it } from 'vitest';
import { normalizeRaw } from '../src/normalize.ts';
import { tokenize } from '../src/tokenizer.ts';

describe('SDD-02 — normalização', () => {
  it('CA-NRM-1 / RF-NRM-2 / RF-NRM-3: remove cabeçalho WMO e terminador "="', () => {
    const raw = 'SAXX SBKP 040200\r\nMETAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016=';
    const { text } = normalizeRaw(raw);
    expect(text.startsWith('METAR')).toBe(true);
    expect(text.endsWith('Q1016')).toBe(true);
  });

  it('CA-NRM-2 / RF-NRM-7: entrada vazia ou só espaços não lança', () => {
    expect(normalizeRaw('').text).toBe('');
    expect(normalizeRaw('   ').text).toBe('');
    expect(normalizeRaw('\r\n\t').text).toBe('');
  });

  it('RF-NRM-1 / RNF-GEN-5: preserva o original byte a byte', () => {
    const raw = '  metar sbkp 040200z  ';
    expect(normalizeRaw(raw).original).toBe(raw);
  });

  it('RF-NRM-5: o texto de trabalho vai a maiúsculas', () => {
    expect(normalizeRaw('metar sbkp').text).toBe('METAR SBKP');
  });

  it('RF-NRM-4: colapsa espaços múltiplos, CR, LF e tab', () => {
    expect(normalizeRaw('METAR\t\tSBKP\r\n  040200Z').text).toBe('METAR SBKP 040200Z');
  });

  it('RF-NRM-6: remove caracteres de controle', () => {
    const raw = `METAR${String.fromCharCode(0)} ${String.fromCharCode(7)}SBKP`;
    expect(normalizeRaw(raw).text).toBe('METAR SBKP');
  });
});

describe('SDD-02 — tokenizer', () => {
  it('CA-TOK-1: separa por espaço e indexa em sequência', () => {
    const tokens = tokenize('METAR  SBKP   040200Z');
    expect(tokens.map((t) => t.value)).toEqual(['METAR', 'SBKP', '040200Z']);
    expect(tokens.map((t) => t.index)).toEqual([0, 1, 2]);
  });

  it('CA-TOK-2 / RF-TOK-2: os deslocamentos recortam exatamente o valor', () => {
    const text = normalizeRaw('METAR SBKP 040200Z 10006KT CAVOK').text;
    for (const token of tokenize(text)) {
      expect(text.slice(token.start, token.end)).toBe(token.value);
    }
  });

  it('RF-TOK-1: texto vazio devolve lista vazia', () => {
    expect(tokenize('')).toEqual([]);
  });
});
