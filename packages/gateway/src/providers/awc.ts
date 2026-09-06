/** SDD-09 (RF-GW-1) — provedor AWC, primário global. */

import { NoReportAvailableError, type RawReport, type WeatherProvider } from '../types.ts';

const USER_AGENT = 'metaria-desktop/0.1 (contato via github.com/pedrobianco/metaria)';

interface AwcEntry {
  rawOb?: string;
  obsTime?: number;
}

export function createAwcProvider(fetchImpl: typeof fetch = fetch): WeatherProvider {
  return {
    id: 'awc',
    supports: () => true,
    async fetchLatest(icao, signal) {
      const url = `https://aviationweather.gov/api/data/metar?ids=${icao}&format=json`;
      const res = await fetchImpl(url, { signal, headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`awc: HTTP ${res.status}`);

      const data = (await res.json()) as AwcEntry[];
      const first = Array.isArray(data) ? data[0] : undefined;
      if (first?.rawOb === undefined) throw new NoReportAvailableError(icao); // RF-GW-7

      const report: RawReport = {
        icao,
        raw: first.rawOb, // RF-GW-5 — sempre o bruto, nunca os campos decodificados
        receivedAtUtc: new Date().toISOString(),
        provider: 'awc',
        fromCache: false,
        ageMinutes: 0,
      };
      // RF-GW-6 — instante absoluto do provedor, quando houver.
      if (first.obsTime !== undefined) {
        return { ...report, observedAtUtc: new Date(first.obsTime * 1000).toISOString() };
      }
      return report;
    },
  };
}
