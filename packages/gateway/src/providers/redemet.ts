/** SDD-09 (RF-GW-2) — provedor REDEMET/DECEA, oficial para o Brasil. Precisa de chave do usuário. */

import { NoReportAvailableError, type WeatherProvider } from '../types.ts';

const USER_AGENT = 'metaria-desktop/0.1 (contato via github.com/pedrobianco/metaria)';
/** Mesmos prefixos citados em RF-GW-4 para a ordem da cadeia. */
const BRAZIL_PREFIX = /^S[BDNSW]/;

interface RedemetResponse {
  data?: { data?: { mens?: string }[] };
}

export function createRedemetProvider(apiKey: string | undefined, fetchImpl: typeof fetch = fetch): WeatherProvider {
  return {
    id: 'redemet',
    // RF-GW-2 — sem chave, o provedor é ignorado silenciosamente.
    supports: (icao) => apiKey !== undefined && apiKey !== '' && BRAZIL_PREFIX.test(icao),
    async fetchLatest(icao, signal) {
      const url = `https://api-redemet.decea.mil.br/mensagens/metar/${icao}?api_key=${apiKey}`;
      const res = await fetchImpl(url, { signal, headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`redemet: HTTP ${res.status}`);

      const body = (await res.json()) as RedemetResponse;
      const raw = body.data?.data?.[0]?.mens;
      if (raw === undefined) throw new NoReportAvailableError(icao);

      return {
        icao,
        raw,
        receivedAtUtc: new Date().toISOString(),
        provider: 'redemet',
        fromCache: false,
        ageMinutes: 0,
      };
    },
  };
}
