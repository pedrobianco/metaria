/** SDD-09 (RNF-GW-6) — requisições simultâneas para a mesma chave compartilham uma única chamada. */

export function createCoalescer<T>(): (key: string, run: () => Promise<T>) => Promise<T> {
  const inFlight = new Map<string, Promise<T>>();

  return (key, run) => {
    const existing = inFlight.get(key);
    if (existing !== undefined) return existing;

    const promise = run().finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  };
}
