/**
 * Só para desenvolvimento fora do Electron (ex.: `vite` sozinho, aberto num navegador comum).
 * `window.metar` de verdade só existe dentro do app empacotado, injetado pelo preload
 * (RF-IPC-3). Nunca entra no build de produção — ver `main.tsx`.
 */

import type { AppStatus, GetReportResult, MetarBridge, ResolvedAirport, Settings } from '@metar/desktop/shared';

const AIRPORTS: ResolvedAirport[] = [
  { icao: 'SBKP', iata: 'VCP', name: 'Viracopos International Airport', city: 'Campinas', country: 'BR', lat: -23.0074, lon: -47.1345, elevationFt: 2170, confidence: 1, matchedOn: 'icao' },
  { icao: 'SBGR', iata: 'GRU', name: 'São Paulo/Guarulhos International Airport', city: 'São Paulo', country: 'BR', lat: -23.4312, lon: -46.4699, elevationFt: 2461, confidence: 0.9, matchedOn: 'municipality' },
];

let settings: Settings = { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15 };

function delay<T>(value: T, ms = 250): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

export function createMockBridge(): MetarBridge {
  return {
    async searchAirports(q) {
      const query = q.trim().toLowerCase();
      const results = query === '' ? [] : AIRPORTS.filter((a) => a.icao.toLowerCase().includes(query) || a.name.toLowerCase().includes(query) || a.city?.toLowerCase().includes(query) === true);
      return delay({ query: q, ambiguous: false, results });
    },
    async getReport(icao, runway) {
      const raw = icao === 'SBGR'
        ? 'METAR SBGR 060300Z 09008KT 9999 FEW030 24/18 Q1015 NOSIG'
        : 'METAR SBKP 060300Z 15015G25KT 4000 -RA BKN012 OVC040 24/22 Q1013 TEMPO 3000 +TSRA BKN008';
      const result: GetReportResult = {
        viewModel: {
          header: {
            icao,
            name: AIRPORTS.find((a) => a.icao === icao)?.name ?? icao,
            ...(AIRPORTS.find((a) => a.icao === icao)?.city !== undefined ? { city: AIRPORTS.find((a) => a.icao === icao)!.city } : {}),
            country: 'BR',
            observedLabel: '06/09 03:00 UTC',
            ageLabel: 'há 18 min',
            stale: false,
            badges: [],
            raw,
          },
          highlights: [
            { id: 'RF-HL-14', severity: 'DESTAQUE', icon: 'alert-triangle', text: 'Condições combinadas — vários pontos de atenção ao mesmo tempo.' },
            { id: 'RF-HL-1', severity: 'ATENCAO', icon: 'visibility', text: 'Visibilidade reduzida (4000 m).' },
            { id: 'RF-HL-3', severity: 'ATENCAO', icon: 'cloud', text: 'Teto baixo (1200 ft).' },
            { id: 'RF-HL-9', severity: 'ATENCAO', icon: 'wind', text: 'Rajada de vento (até 25 kt).' },
          ],
          blocks: [
            { id: 'WIND', title: 'Vento', primary: '150° / 15 kt', secondary: 'rajada de 25 kt' },
            { id: 'VISIBILITY', title: 'Visibilidade', primary: '4000 m' },
            { id: 'CEILING', title: 'Teto', primary: '1200 ft', layers: ['Nublado, base a 1200 ft', 'Encoberto, base a 4000 ft'] },
            { id: 'WEATHER', title: 'Tempo presente', items: ['Chuva fraca'] },
            { id: 'TEMPERATURE', title: 'Temperatura', primary: '24°C', secondary: 'ponto de orvalho 22°C' },
            { id: 'HUMIDITY', title: 'Umidade relativa', primary: '~89%', note: 'aproximado' },
            { id: 'PRESSURE', title: 'Pressão', primary: '1013 hPa', secondary: '29.91 inHg (convertido)' },
            { id: 'TREND', title: 'Tendência', items: ['TEMPO visibilidade 3000 m, trovoada com chuva forte, nublado a 800 ft'] },
          ],
          runway: {
            selected: runway ?? '15',
            suggestedIdent: '15',
            components: [
              { ident: '15', headwindLabel: 'proa', headwindKt: 14, crosswindKt: 6, crosswindSide: 'direita', indeterminateVrb: false, gustLine: 'rajada: proa 23 kt / cruzado 9 kt pela direita' },
              { ident: '33', headwindLabel: 'cauda', headwindKt: 14, crosswindKt: 6, crosswindSide: 'esquerda', indeterminateVrb: false, gustLine: 'rajada: cauda 23 kt / cruzado 9 kt pela esquerda' },
            ],
          },
          decoded: raw.split(' ').map((token) => ({ token, explanation: 'exemplo (modo de desenvolvimento)' })),
          attribution: ['NOAA / Aviation Weather Center', 'DECEA / REDEMET', 'OurAirports (domínio público, sem garantia de exatidão)'],
          disclaimer: 'O Metaria descreve as condições relatadas no METAR. Não calcula desempenho, não compara com limites de aeronave e não avalia aptidão operacional.',
        },
        meta: { provider: 'awc', fromCache: false, ageMinutes: 18, offline: false },
      };
      return delay(result, 400);
    },
    async getRawReport(icao) {
      return delay(icao === 'SBGR' ? 'METAR SBGR 060300Z 09008KT 9999 FEW030 24/18 Q1015 NOSIG' : 'METAR SBKP 060300Z 15015G25KT 4000 -RA BKN012 OVC040 24/22 Q1013 TEMPO 3000 +TSRA BKN008');
    },
    async getStatus() {
      const status: AppStatus = {
        version: '0.1.0-dev',
        buildDateUtc: 'dev (não empacotado)',
        online: true,
        providers: [{ id: 'awc', breakerOpen: false }],
        airportIndexGeneratedAt: new Date().toISOString(),
      };
      return delay(status);
    },
    async getSettings() {
      return delay(settings);
    },
    async setSettings(patch) {
      settings = { ...settings, ...patch };
      return delay(settings);
    },
  };
}
