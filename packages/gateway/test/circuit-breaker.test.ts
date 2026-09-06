import { describe, expect, it } from 'vitest';
import { createCircuitBreaker } from '../src/circuit-breaker.ts';

describe('SDD-09 — circuit breaker (RNF-GW-4)', () => {
  it('abre depois de 5 falhas em 60 s e fecha depois de 120 s', () => {
    let now = 0;
    const breaker = createCircuitBreaker({}, () => now);
    for (let i = 0; i < 4; i += 1) breaker.recordFailure();
    expect(breaker.isOpen()).toBe(false);
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(true);

    now += 119_000;
    expect(breaker.isOpen()).toBe(true);
    now += 2_000;
    expect(breaker.isOpen()).toBe(false);
  });

  it('sucesso zera a contagem de falhas', () => {
    let now = 0;
    const breaker = createCircuitBreaker({}, () => now);
    for (let i = 0; i < 4; i += 1) breaker.recordFailure();
    breaker.recordSuccess();
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(false);
  });

  it('falhas fora da janela de 60 s não se acumulam', () => {
    let now = 0;
    const breaker = createCircuitBreaker({}, () => now);
    for (let i = 0; i < 4; i += 1) breaker.recordFailure();
    now += 61_000;
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(false);
  });
});
