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

/**
 * O conteúdo real é montado no processo principal, no idioma das configurações (RNF-GEN-7). Aqui
 * é só um exemplo, mas precisa variar com o idioma: senão `npm run dev` mostra português mesmo em
 * inglês e parece que a tradução não funciona.
 */
const SAMPLE = {
  'pt-BR': {
    wind: 'Vento', visibility: 'Visibilidade', ceiling: 'Teto', weather: 'Tempo presente', temperature: 'Temperatura',
    humidity: 'Umidade relativa', pressure: 'Pressão', trend: 'Tendência',
    gust: 'Rajada de vento (até 25 kt).', combined: 'Condições combinadas — vários pontos de atenção ao mesmo tempo.',
    lowVisibility: 'Visibilidade reduzida (4000 m).', lowCeiling: 'Teto baixo (1200 ft).',
    gustSecondary: 'rajada de 25 kt', layers: ['Nublado, base a 1200 ft', 'Encoberto, base a 4000 ft'],
    rain: 'Chuva fraca', dewPoint: 'ponto de orvalho 22°C', approximate: 'aproximado', converted: '29.91 inHg (convertido)',
    trendItem: 'TEMPO visibilidade 3000 m, trovoada com chuva forte, nublado a 800 ft',
    gustLine: 'rajada: proa 23 kt / cruzado 9 kt pela direita', age: 'há 18 min',
    token: 'exemplo (modo de desenvolvimento)',
    disclaimer: 'O Metaria descreve as condições relatadas no METAR. Não avalia aptidão operacional.',
  },
  'pt-PT': {
    wind: 'Vento', visibility: 'Visibilidade', ceiling: 'Tecto', weather: 'Tempo presente', temperature: 'Temperatura',
    humidity: 'Humidade relativa', pressure: 'Pressão', trend: 'Tendência',
    gust: 'Rajada de vento (até 25 kt).', combined: 'Condições combinadas — vários pontos de atenção em simultâneo.',
    lowVisibility: 'Visibilidade reduzida (4000 m).', lowCeiling: 'Tecto baixo (1200 ft).',
    gustSecondary: 'rajada de 25 kt', layers: ['Nublado, base a 1200 ft', 'Encoberto, base a 4000 ft'],
    rain: 'Chuvisco fraco', dewPoint: 'ponto de orvalho 22°C', approximate: 'aproximado', converted: '29.91 inHg (convertido)',
    trendItem: 'TEMPO visibilidade 3000 m, trovoada com chuva forte, nublado a 800 ft',
    gustLine: 'rajada: proa 23 kt / cruzado 9 kt pela direita', age: 'há 18 min',
    token: 'exemplo (modo de desenvolvimento)',
    disclaimer: 'O Metaria descreve as condições comunicadas no METAR. Não avalia aptidão operacional.',
  },
  en: {
    wind: 'Wind', visibility: 'Visibility', ceiling: 'Ceiling', weather: 'Present weather', temperature: 'Temperature',
    humidity: 'Relative humidity', pressure: 'Pressure', trend: 'Trend',
    gust: 'Wind gust (up to 25 kt).', combined: 'Combined conditions — several points of attention at once.',
    lowVisibility: 'Reduced visibility (4000 m).', lowCeiling: 'Low ceiling (1200 ft).',
    gustSecondary: 'gusting 25 kt', layers: ['Broken, base at 1200 ft', 'Overcast, base at 4000 ft'],
    rain: 'Light rain', dewPoint: 'dew point 22°C', approximate: 'approximate', converted: '29.91 inHg (converted)',
    trendItem: 'TEMPO visibility 3000 m, thunderstorm with heavy rain, broken at 800 ft',
    gustLine: 'gust: headwind 23 kt / crosswind 9 kt from the right', age: '18 min ago',
    token: 'sample (development mode)',
    disclaimer: 'Metaria describes the conditions reported in the METAR. It does not assess operational fitness.',
  },
  es: {
    wind: 'Viento', visibility: 'Visibilidad', ceiling: 'Techo', weather: 'Tiempo presente', temperature: 'Temperatura',
    humidity: 'Humedad relativa', pressure: 'Presión', trend: 'Tendencia',
    gust: 'Racha de viento (hasta 25 kt).', combined: 'Condiciones combinadas — varios puntos de atención a la vez.',
    lowVisibility: 'Visibilidad reducida (4000 m).', lowCeiling: 'Techo bajo (1200 ft).',
    gustSecondary: 'racha de 25 kt', layers: ['Nubosidad fragmentada, base a 1200 ft', 'Cielo cubierto, base a 4000 ft'],
    rain: 'Lluvia débil', dewPoint: 'punto de rocío 22°C', approximate: 'aproximado', converted: '29.91 inHg (convertido)',
    trendItem: 'TEMPO visibilidad 3000 m, tormenta con lluvia fuerte, nubosidad fragmentada a 800 ft',
    gustLine: 'racha: de frente 23 kt / cruzado 9 kt por la derecha', age: 'hace 18 min',
    token: 'ejemplo (modo de desarrollo)',
    disclaimer: 'Metaria describe las condiciones informadas en el METAR. No evalúa la aptitud operacional.',
  },
} as const;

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
      const t = SAMPLE[settings.language] ?? SAMPLE['pt-BR'];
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
            ageLabel: t.age,
            stale: false,
            badges: [],
            raw,
          },
          highlights: [
            { id: 'RF-HL-14', severity: 'DESTAQUE', icon: 'alert-triangle', text: t.combined },
            { id: 'RF-HL-1', severity: 'ATENCAO', icon: 'visibility', text: t.lowVisibility },
            { id: 'RF-HL-3', severity: 'ATENCAO', icon: 'cloud', text: t.lowCeiling },
            { id: 'RF-HL-9', severity: 'ATENCAO', icon: 'wind', text: t.gust },
          ],
          blocks: [
            { id: 'WIND', title: t.wind, primary: '150° / 15 kt', secondary: t.gustSecondary },
            { id: 'VISIBILITY', title: t.visibility, primary: '4000 m' },
            { id: 'CEILING', title: t.ceiling, primary: '1200 ft', layers: [...t.layers] },
            { id: 'WEATHER', title: t.weather, items: [t.rain] },
            { id: 'TEMPERATURE', title: t.temperature, primary: '24°C', secondary: t.dewPoint },
            { id: 'HUMIDITY', title: t.humidity, primary: '~89%', note: t.approximate },
            { id: 'PRESSURE', title: t.pressure, primary: '1013 hPa', secondary: t.converted },
            { id: 'TREND', title: t.trend, items: [t.trendItem] },
          ],
          runway: {
            selected: runway ?? '15',
            suggestedIdent: '15',
            components: [
              { ident: '15', headwindLabel: 'proa', headwindKt: 14, crosswindKt: 6, crosswindSide: 'direita', indeterminateVrb: false, gustLine: t.gustLine },
              { ident: '33', headwindLabel: 'cauda', headwindKt: 14, crosswindKt: 6, crosswindSide: 'esquerda', indeterminateVrb: false, gustLine: t.gustLine },
            ],
          },
          decoded: raw.split(' ').map((token) => ({ token, explanation: t.token })),
          attribution: ['NOAA / Aviation Weather Center', 'DECEA / REDEMET', 'OurAirports (domínio público, sem garantia de exatidão)'],
          disclaimer: t.disclaimer,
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
    async downloadUpdate() {
      // Dev não baixa nada: o download real é do processo principal (RF-REL-19).
      throw Object.assign(new Error('indisponível em modo de desenvolvimento'), { code: 'UPDATE_FAILED' });
    },
    async setSettings(patch) {
      settings = { ...settings, ...patch };
      return delay(settings);
    },
  };
}
