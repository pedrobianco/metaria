/** SDD-09 (RNF-GW-4) — 5 falhas em 60 s abre por 120 s. */

export interface CircuitBreaker {
  isOpen(): boolean;
  recordSuccess(): void;
  recordFailure(): void;
}

export function createCircuitBreaker(
  options: { failureThreshold?: number; failureWindowMs?: number; openDurationMs?: number } = {},
  now: () => number = Date.now,
): CircuitBreaker {
  const failureThreshold = options.failureThreshold ?? 5;
  const failureWindowMs = options.failureWindowMs ?? 60_000;
  const openDurationMs = options.openDurationMs ?? 120_000;

  let failureTimestamps: number[] = [];
  let openUntil: number | undefined;

  return {
    isOpen(): boolean {
      if (openUntil === undefined) return false;
      if (now() >= openUntil) {
        openUntil = undefined;
        failureTimestamps = [];
        return false;
      }
      return true;
    },
    recordSuccess(): void {
      failureTimestamps = [];
    },
    recordFailure(): void {
      const t = now();
      failureTimestamps = failureTimestamps.filter((ts) => t - ts < failureWindowMs);
      failureTimestamps.push(t);
      if (failureTimestamps.length >= failureThreshold) {
        openUntil = t + openDurationMs;
      }
    },
  };
}
