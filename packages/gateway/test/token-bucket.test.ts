import { describe, expect, it } from 'vitest';
import { createTokenBucket } from '../src/token-bucket.ts';

describe('SDD-09 — token bucket (RNF-GW-3)', () => {
  it('permite até a capacidade e depois recusa', () => {
    let now = 0;
    const bucket = createTokenBucket(60, () => now); // 60/min = 1/s
    for (let i = 0; i < 60; i += 1) expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);
  });

  it('recarrega com o tempo', () => {
    let now = 0;
    const bucket = createTokenBucket(60, () => now);
    for (let i = 0; i < 60; i += 1) bucket.tryTake();
    expect(bucket.tryTake()).toBe(false);
    now += 1_000; // 1 s → 1 token a 60/min
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);
  });
});
