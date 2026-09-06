/** SDD-09 — orquestra a cadeia de provedores com cache, resiliência e coalescência. */

import { createCircuitBreaker, type CircuitBreaker } from './circuit-breaker.ts';
import { createCoalescer } from './coalesce.ts';
import { createL1Cache, type L1Cache } from './cache-l1.ts';
import type { L2Cache } from './cache-l2.ts';
import { createTokenBucket, type TokenBucket } from './token-bucket.ts';
import { AllProvidersUnavailableError, type GetReportResult, type RawReport, type WeatherProvider } from './types.ts';

const BRAZIL_PREFIX = /^S[BDNSW]/; // RF-GW-4
const L1_TTL_MS = 60_000; // RNF-GW-1
const PROVIDER_TIMEOUT_MS = 3_000; // RNF-GW-5
const CHAIN_BUDGET_MS = 8_000; // RNF-GW-5
const RATE_PER_MINUTE = 60; // RNF-GW-3 — abaixo dos 100/min publicados pela AWC

export interface GatewayOptions {
  providers: readonly WeatherProvider[];
  l2Cache: L2Cache;
  /** RNF-GW-9 — verificado antes de tentar a cadeia; sem rede, vai direto ao cache L2. */
  isOnline?: () => Promise<boolean>;
  now?: () => number;
  random?: () => number;
  providerTimeoutMs?: number;
  chainBudgetMs?: number;
}

function chainOrder(providers: readonly WeatherProvider[], icao: string): WeatherProvider[] {
  const usable = providers.filter((p) => p.supports(icao));
  const redemet = usable.filter((p) => p.id === 'redemet');
  const others = usable.filter((p) => p.id !== 'redemet');
  // RF-GW-4 — ICAO SB/SD/SN/SS/SW: redemet primeiro; demais: awc primeiro (ordem de `providers`).
  return BRAZIL_PREFIX.test(icao) ? [...redemet, ...others] : [...others, ...redemet];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(err: unknown): boolean {
  if (err instanceof Error && /HTTP 5\d\d/.test(err.message)) return true;
  return err instanceof TypeError; // fetch lança TypeError em erro de rede
}

export function createGateway(options: GatewayOptions) {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const providerTimeoutMs = options.providerTimeoutMs ?? PROVIDER_TIMEOUT_MS;
  const chainBudgetMs = options.chainBudgetMs ?? CHAIN_BUDGET_MS;
  const isOnline = options.isOnline ?? (async () => true);

  const l1: L1Cache = createL1Cache(now);
  const buckets = new Map<string, TokenBucket>();
  const breakers = new Map<string, CircuitBreaker>();
  const coalesce = createCoalescer<GetReportResult>();

  function bucketFor(providerId: string): TokenBucket {
    let b = buckets.get(providerId);
    if (b === undefined) {
      b = createTokenBucket(RATE_PER_MINUTE, now);
      buckets.set(providerId, b);
    }
    return b;
  }

  function breakerFor(providerId: string): CircuitBreaker {
    let b = breakers.get(providerId);
    if (b === undefined) {
      b = createCircuitBreaker({}, now);
      breakers.set(providerId, b);
    }
    return b;
  }

  async function callProvider(provider: WeatherProvider, icao: string, deadline: number): Promise<RawReport> {
    const breaker = breakerFor(provider.id);
    if (breaker.isOpen()) throw new Error(`${provider.id}: circuito aberto`); // CA-GW-4 — não emite requisição

    if (!bucketFor(provider.id).tryTake()) throw new Error(`${provider.id}: limite de requisições local`);

    const attempt = async (): Promise<RawReport> => {
      const controller = new AbortController();
      const remaining = Math.max(0, deadline - now());
      const timeout = setTimeout(() => controller.abort(), Math.min(providerTimeoutMs, remaining));
      try {
        return await provider.fetchLatest(icao, controller.signal);
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      const report = await attempt();
      breaker.recordSuccess();
      return report;
    } catch (err) {
      // RNF-GW-8 — retry só em erro de rede/5xx, no máximo 1 vez, com jitter. Nunca em 4xx.
      if (isRetryable(err) && now() < deadline) {
        await sleep(50 + random() * 100);
        try {
          const report = await attempt();
          breaker.recordSuccess();
          return report;
        } catch (retryErr) {
          breaker.recordFailure();
          throw retryErr;
        }
      }
      breaker.recordFailure();
      throw err;
    }
  }

  async function fromL2(icao: string): Promise<GetReportResult | undefined> {
    const cached = await options.l2Cache.get(icao);
    if (cached === undefined) return undefined;
    const ageMinutes = (now() - new Date(cached.receivedAtUtc).getTime()) / 60_000;
    return { report: { ...cached, fromCache: true, ageMinutes }, offline: true };
  }

  async function getReport(icao: string): Promise<GetReportResult> {
    return coalesce(icao, async () => {
      const l1Hit = l1.get(icao);
      if (l1Hit !== undefined) return { report: l1Hit, offline: false };

      // RNF-GW-9 / RF-IPC-10 — sem rede, cache L2 direto, sem esperar timeouts.
      if (!(await isOnline())) {
        const l2Hit = await fromL2(icao);
        if (l2Hit !== undefined) return l2Hit;
        throw new AllProvidersUnavailableError(icao, ['offline']);
      }

      const deadline = now() + chainBudgetMs;
      const causes: unknown[] = [];
      for (const provider of chainOrder(options.providers, icao)) {
        if (now() >= deadline) break;
        try {
          const report = await callProvider(provider, icao, deadline);
          l1.set(icao, report, L1_TTL_MS);
          await options.l2Cache.set(icao, report);
          return { report, offline: false };
        } catch (err) {
          causes.push(err);
        }
      }

      // RF-GW-8 — só lança AllProvidersUnavailable se o cache L2 também estiver vazio.
      const l2Hit = await fromL2(icao);
      if (l2Hit !== undefined) return l2Hit;
      throw new AllProvidersUnavailableError(icao, causes);
    });
  }

  return { getReport };
}

export type Gateway = ReturnType<typeof createGateway>;
