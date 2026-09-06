/** SDD-09 (RNF-GW-3) — token bucket por provedor, configurado abaixo do limite publicado. */

export interface TokenBucket {
  tryTake(): boolean;
}

export function createTokenBucket(ratePerMinute: number, now: () => number = Date.now): TokenBucket {
  const capacity = ratePerMinute;
  const refillPerMs = ratePerMinute / 60_000;
  let tokens = capacity;
  let lastRefill = now();

  return {
    tryTake(): boolean {
      const t = now();
      tokens = Math.min(capacity, tokens + (t - lastRefill) * refillPerMs);
      lastRefill = t;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}
