import { describe, expect, it } from 'vitest';
import { IpcError } from '../src/shared/ipc.ts';
import { assertValidIcao, clampLimit, clampQuery } from '../src/main/validation.ts';

describe('SDD-10 — validação de entrada (RF-IPC-4)', () => {
  it('RF-IPC-6: ICAO inválido lança INVALID_ICAO', () => {
    expect(() => assertValidIcao('SB')).toThrow(IpcError);
    try {
      assertValidIcao('SB');
    } catch (err) {
      expect((err as IpcError).code).toBe('INVALID_ICAO');
    }
  });

  it('CA-IPC-3: "SB" não é um ICAO válido', () => {
    expect(() => assertValidIcao('SB')).toThrow(IpcError);
  });

  it('ICAO válido é normalizado para maiúsculas', () => {
    expect(assertValidIcao('sbkp')).toBe('SBKP');
  });

  it('limit fora da faixa cai para o padrão ou é limitado ao teto', () => {
    expect(clampLimit(undefined)).toBe(10);
    expect(clampLimit(-5)).toBe(10);
    expect(clampLimit(1000)).toBe(50);
    expect(clampLimit(3)).toBe(3);
  });

  it('query muito longa é cortada', () => {
    const long = 'a'.repeat(500);
    expect(clampQuery(long).length).toBe(100);
  });
});
