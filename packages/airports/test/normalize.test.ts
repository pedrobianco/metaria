import { describe, expect, it } from 'vitest';
import { normalizeQuery } from '../src/normalize.ts';

describe('SDD-08 — normalizeQuery', () => {
  it('RF-APT-10: minúsculas, sem diacríticos, sem pontuação, espaços colapsados', () => {
    expect(normalizeQuery('São Paulo')).toBe('sao paulo');
    expect(normalizeQuery('sao paulo')).toBe('sao paulo');
    expect(normalizeQuery('  Viracopos!!  ')).toBe('viracopos');
    expect(normalizeQuery('Aeroporto,  Internacional')).toBe('aeroporto internacional');
  });

  it('CA-APT-6: string vazia normaliza para string vazia', () => {
    expect(normalizeQuery('')).toBe('');
    expect(normalizeQuery('   ')).toBe('');
  });
});
