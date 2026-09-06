/** SDD-09 (RF-GW-3) — provedor de fallback simples, texto puro em duas linhas. */

import { NoReportAvailableError, type WeatherProvider } from '../types.ts';

const USER_AGENT = 'metaria-desktop/0.1 (contato via github.com/pedrobianco/metaria)';

export function createTgftpProvider(fetchImpl: typeof fetch = fetch): WeatherProvider {
  return {
    id: 'tgftp',
    supports: () => true,
    async fetchLatest(icao, signal) {
      const url = `https://tgftp.nws.noaa.gov/data/observations/metar/stations/${icao}.TXT`;
      const res = await fetchImpl(url, { signal, headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`tgftp: HTTP ${res.status}`);

      const text = await res.text();
      // Duas linhas: data/hora da coleta, depois o METAR bruto.
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
      const raw = lines[1];
      if (raw === undefined) throw new NoReportAvailableError(icao);

      return {
        icao,
        raw,
        receivedAtUtc: new Date().toISOString(),
        provider: 'tgftp',
        fromCache: false,
        ageMinutes: 0,
      };
    },
  };
}
