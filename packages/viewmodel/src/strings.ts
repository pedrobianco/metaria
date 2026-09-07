/**
 * SDD-11 / RNF-GEN-7 — todo texto que o ViewModel produz, por idioma. Antes estava embutido em
 * `blocks.ts`/`decode-tokens.ts`/`runway-panel.ts`/`index.ts` em pt-BR, o que deixava o app
 * metade traduzido: só a casca (botões, telas) seguia o idioma escolhido, o conteúdo não.
 *
 * `RNF-GEN-6` vale aqui igual ao catálogo de destaques: descreve o que o informe relata, nunca
 * aptidão operacional.
 */

import { resolveLocale, type Descriptor, type Locale, type Phenomenon } from '@metar/core';

export interface ViewModelStrings {
  blockTitles: {
    wind: string;
    visibility: string;
    ceiling: string;
    weather: string;
    temperature: string;
    humidity: string;
    pressure: string;
    supplementary: string;
    trend: string;
  };
  /** Descritores e fenômenos da Tabela 4678 — a chave é o código do METAR. Tipados pelo `core`
   * de propósito: um fenômeno novo na tabela quebra a compilação até ser traduzido nos 4 idiomas. */
  descriptors: Record<Descriptor, string>;
  phenomena: Record<Phenomenon, string>;
  intensity: { LIGHT: string; MODERATE: string; HEAVY: string };
  cloudAmount: { FEW: string; SCT: string; BKN: string; OVC: string; UNKNOWN: string };

  unidentifiedWeather: string;
  vicinity: string;
  cloudBaseUnknown: string;
  cloudBaseAt(feet: number): string;
  cumulonimbus: string;
  toweringCumulus: string;

  windNotReported: string;
  calm: string;
  windDirectionUnknown: string;
  windVariable: string;
  windSpeedUnknown: string;
  gustOf(speed: number, unit: string): string;
  varyingBetween(from: number, to: number): string;

  visibilityUnknown: string;
  visibilityNotReported: string;
  convertedMeters(meters: number): string;
  minimumVisibility(meters: number, direction: string): string;
  noDirectionalVariation: string;

  ceilingFromVerticalVisibility: string;
  dewPoint(celsius: number): string;
  humidityApproximate: string;
  convertedInHg(value: string): string;
  convertedHPa(value: number): string;

  windShearAllRunways: string;
  windShearRunways(runways: string): string;
  seaTemperature(value: string): string;
  seaTemperatureUnknown: string;
  runwayClosedSnow(runway: string): string;
  runwayStateReported(runway: string): string;

  nosig: string;
  trendFrom(time: string): string;
  trendUntil(time: string): string;
  trendAt(time: string): string;

  observedAtUnknown: string;
  observedApproximate(day: number, hour: string, minute: string): string;
  ageUnknown: string;
  ageJustNow: string;
  ageMinutes(minutes: number): string;

  headwindLabel: { proa: string; cauda: string };
  gustLine(headwindLabel: string, headwind: number, crosswind: number, side: string): string;
  variationLine(min: number, max: number): string;
  sideLeft: string;
  sideRight: string;

  tokenUnrecognized: string;
  tokens: {
    reportType: string;
    corrected: string;
    amended: string;
    delayed: string;
    station(icao: string): string;
    observedAt(day: string, hour: string, minute: string): string;
    nil: string;
    auto: string;
    wind: string;
    windVariation: string;
    cavok: string;
    visibility: string;
    visibilityMiles: string;
    minimumVisibility: string;
    rvr: string;
    presentWeather: string;
    recentWeather: string;
    cloudLayer: string;
    verticalVisibility: string;
    skyInterpretation: string;
    temperatureDewPoint: string;
    pressureHPa: string;
    pressureInHg: string;
    windShear: string;
    seaState: string;
    runwayState: string;
    nosig: string;
    trendStart: string;
    trendTime: string;
    nsw: string;
    remarks: string;
    uncatalogued: string;
  };

  attribution: readonly string[];
  disclaimer: string;
}

const DESCRIPTORS_PT_BR = { MI: 'rasteiro', BC: 'em bancos', PR: 'parcial', DR: 'levantada pelo vento baixo', BL: 'soprada pelo vento', SH: 'pancada de', TS: 'trovoada com', FZ: 'congelante' };
const PHENOMENA_PT_BR = { DZ: 'garoa', RA: 'chuva', SN: 'neve', SG: 'grãos de neve', IC: 'cristais de gelo', PL: 'pelotas de gelo', GR: 'granizo', GS: 'granizo miúdo', UP: 'precipitação não identificada', BR: 'névoa úmida', FG: 'nevoeiro', FU: 'fumaça', VA: 'cinza vulcânica', DU: 'poeira', SA: 'areia', HZ: 'névoa seca', PY: 'spray', PO: 'redemoinho de poeira', SQ: 'rajada/linha de instabilidade', FC: 'nuvem funil/tornado', SS: 'tempestade de areia', DS: 'tempestade de poeira' };

const ptBR: ViewModelStrings = {
  blockTitles: { wind: 'Vento', visibility: 'Visibilidade', ceiling: 'Teto', weather: 'Tempo presente', temperature: 'Temperatura', humidity: 'Umidade relativa', pressure: 'Pressão', supplementary: 'Informações suplementares', trend: 'Tendência' },
  descriptors: DESCRIPTORS_PT_BR,
  phenomena: PHENOMENA_PT_BR,
  intensity: { LIGHT: 'fraca', MODERATE: '', HEAVY: 'forte' },
  cloudAmount: { FEW: 'poucas nuvens', SCT: 'nuvens esparsas', BKN: 'nublado', OVC: 'encoberto', UNKNOWN: 'quantidade não determinada' },
  unidentifiedWeather: 'tempo presente não identificado (sensor)',
  vicinity: 'na vizinhança',
  cloudBaseUnknown: 'altura da base não determinada',
  cloudBaseAt: (ft) => `base a ${ft} ft`,
  cumulonimbus: ' — cumulonimbus',
  toweringCumulus: ' — torre de cumulus',
  windNotReported: 'não informado',
  calm: 'calmaria (00000)',
  windDirectionUnknown: 'direção não determinada',
  windVariable: 'variável',
  windSpeedUnknown: 'velocidade não determinada',
  gustOf: (s, u) => `rajada de ${s} ${u}`,
  varyingBetween: (a, b) => `variando entre ${a}° e ${b}°`,
  visibilityUnknown: 'não determinada',
  visibilityNotReported: 'não informada',
  convertedMeters: (m) => `${m} m (convertido)`,
  minimumVisibility: (m, d) => `mínima de ${m} m a ${d}`,
  noDirectionalVariation: 'estação sem variação direcional',
  ceilingFromVerticalVisibility: ' (a partir da visibilidade vertical)',
  dewPoint: (c) => `ponto de orvalho ${c}°C`,
  humidityApproximate: 'aproximado — calculado a partir de temperatura e orvalho arredondados',
  convertedInHg: (v) => `${v} inHg (convertido)`,
  convertedHPa: (v) => `${v} hPa (convertido)`,
  windShearAllRunways: 'cortante em todas as pistas',
  windShearRunways: (r) => `cortante na(s) pista(s) ${r}`,
  seaTemperature: (v) => `temperatura do mar ${v}`,
  seaTemperatureUnknown: 'não determinada',
  runwayClosedSnow: (r) => `pista ${r} fechada por neve/gelo (SNOCLO)`,
  runwayStateReported: (r) => `estado da pista ${r} relatado`,
  nosig: 'sem variação significativa prevista (NOSIG)',
  trendFrom: (t) => `de ${t}`,
  trendUntil: (t) => `até ${t}`,
  trendAt: (t) => `às ${t}`,
  observedAtUnknown: 'instante não determinado (informe truncado)',
  observedApproximate: (d, h, m) => `dia ${d}, ${h}:${m} UTC (data aproximada)`,
  ageUnknown: 'idade desconhecida',
  ageJustNow: 'agora mesmo',
  ageMinutes: (min) => (min === 1 ? 'há 1 min' : `há ${min} min`),
  headwindLabel: { proa: 'proa', cauda: 'cauda' },
  gustLine: (label, hw, xw, side) => `rajada: ${label} ${hw} kt / cruzado ${xw} kt pela ${side}`,
  variationLine: (min, max) => `cruzado entre ${min} kt e ${max} kt com a variação do vento`,
  sideLeft: 'esquerda',
  sideRight: 'direita',
  tokenUnrecognized: 'não reconhecido',
  tokens: {
    reportType: 'tipo de informe',
    corrected: 'informe corrigido',
    amended: 'informe emendado',
    delayed: 'informe atrasado',
    station: (icao) => `indicador de localidade ${icao}`,
    observedAt: (d, h, m) => `dia ${d}, ${h}:${m} UTC`,
    nil: 'informe ausente',
    auto: 'estação automática',
    wind: 'vento',
    windVariation: 'variação de direção do vento',
    cavok: 'teto e visibilidade OK',
    visibility: 'visibilidade horizontal',
    visibilityMiles: 'visibilidade em milhas terrestres',
    minimumVisibility: 'visibilidade mínima direcional',
    rvr: 'alcance visual da pista (RVR)',
    presentWeather: 'tempo presente',
    recentWeather: 'tempo recente',
    cloudLayer: 'camada de nuvem',
    verticalVisibility: 'visibilidade vertical',
    skyInterpretation: 'interpretação de céu',
    temperatureDewPoint: 'temperatura e ponto de orvalho',
    pressureHPa: 'pressão QNH em hectopascais',
    pressureInHg: 'pressão em polegadas de mercúrio',
    windShear: 'cortante do vento',
    seaState: 'temperatura e estado do mar',
    runwayState: 'estado da pista',
    nosig: 'sem variação significativa prevista',
    trendStart: 'início de grupo de tendência',
    trendTime: 'horário da tendência',
    nsw: 'sem tempo significativo previsto',
    remarks: 'início das observações suplementares (RMK)',
    uncatalogued: 'observação suplementar (RMK) ou grupo não catalogado',
  },
  attribution: ['NOAA / Aviation Weather Center', 'DECEA / REDEMET', 'OurAirports (domínio público, sem garantia de exatidão)'],
  disclaimer: 'O Metaria descreve as condições relatadas no METAR. Não calcula desempenho, não compara com limites de aeronave e não avalia aptidão operacional.',
};

const ptPT: ViewModelStrings = {
  ...ptBR,
  blockTitles: { ...ptBR.blockTitles, ceiling: 'Tecto', weather: 'Tempo presente', humidity: 'Humidade relativa', supplementary: 'Informações suplementares' },
  phenomena: { ...PHENOMENA_PT_BR, BR: 'névoa húmida', FU: 'fumo', DZ: 'chuvisco' },
  cloudAmount: { ...ptBR.cloudAmount, FEW: 'poucas nuvens', SCT: 'nuvens dispersas' },
  calm: 'vento nulo (00000)',
  humidityApproximate: 'aproximado — calculado a partir de temperatura e ponto de orvalho arredondados',
  observedAtUnknown: 'instante não determinado (informação truncada)',
  ceilingFromVerticalVisibility: ' (a partir da visibilidade vertical)',
  attribution: ptBR.attribution,
  disclaimer: 'O Metaria descreve as condições comunicadas no METAR. Não calcula desempenho, não compara com limites da aeronave e não avalia aptidão operacional.',
};

const en: ViewModelStrings = {
  blockTitles: { wind: 'Wind', visibility: 'Visibility', ceiling: 'Ceiling', weather: 'Present weather', temperature: 'Temperature', humidity: 'Relative humidity', pressure: 'Pressure', supplementary: 'Supplementary information', trend: 'Trend' },
  descriptors: { MI: 'shallow', BC: 'patches of', PR: 'partial', DR: 'low drifting', BL: 'blowing', SH: 'showers of', TS: 'thunderstorm with', FZ: 'freezing' },
  phenomena: { DZ: 'drizzle', RA: 'rain', SN: 'snow', SG: 'snow grains', IC: 'ice crystals', PL: 'ice pellets', GR: 'hail', GS: 'small hail', UP: 'unidentified precipitation', BR: 'mist', FG: 'fog', FU: 'smoke', VA: 'volcanic ash', DU: 'dust', SA: 'sand', HZ: 'haze', PY: 'spray', PO: 'dust whirls', SQ: 'squall', FC: 'funnel cloud/tornado', SS: 'sandstorm', DS: 'duststorm' },
  intensity: { LIGHT: 'light', MODERATE: '', HEAVY: 'heavy' },
  cloudAmount: { FEW: 'few clouds', SCT: 'scattered clouds', BKN: 'broken', OVC: 'overcast', UNKNOWN: 'amount not determined' },
  unidentifiedWeather: 'present weather not identified (sensor)',
  vicinity: 'in the vicinity',
  cloudBaseUnknown: 'base height not determined',
  cloudBaseAt: (ft) => `base at ${ft} ft`,
  cumulonimbus: ' — cumulonimbus',
  toweringCumulus: ' — towering cumulus',
  windNotReported: 'not reported',
  calm: 'calm (00000)',
  windDirectionUnknown: 'direction not determined',
  windVariable: 'variable',
  windSpeedUnknown: 'speed not determined',
  gustOf: (s, u) => `gusting ${s} ${u}`,
  varyingBetween: (a, b) => `varying between ${a}° and ${b}°`,
  visibilityUnknown: 'not determined',
  visibilityNotReported: 'not reported',
  convertedMeters: (m) => `${m} m (converted)`,
  minimumVisibility: (m, d) => `minimum ${m} m to the ${d}`,
  noDirectionalVariation: 'station without directional variation',
  ceilingFromVerticalVisibility: ' (from vertical visibility)',
  dewPoint: (c) => `dew point ${c}°C`,
  humidityApproximate: 'approximate — computed from rounded temperature and dew point',
  convertedInHg: (v) => `${v} inHg (converted)`,
  convertedHPa: (v) => `${v} hPa (converted)`,
  windShearAllRunways: 'wind shear on all runways',
  windShearRunways: (r) => `wind shear on runway(s) ${r}`,
  seaTemperature: (v) => `sea temperature ${v}`,
  seaTemperatureUnknown: 'not determined',
  runwayClosedSnow: (r) => `runway ${r} closed by snow/ice (SNOCLO)`,
  runwayStateReported: (r) => `runway ${r} state reported`,
  nosig: 'no significant change expected (NOSIG)',
  trendFrom: (t) => `from ${t}`,
  trendUntil: (t) => `until ${t}`,
  trendAt: (t) => `at ${t}`,
  observedAtUnknown: 'time not determined (truncated report)',
  observedApproximate: (d, h, m) => `day ${d}, ${h}:${m} UTC (approximate date)`,
  ageUnknown: 'age unknown',
  ageJustNow: 'just now',
  ageMinutes: (min) => (min === 1 ? '1 min ago' : `${min} min ago`),
  headwindLabel: { proa: 'headwind', cauda: 'tailwind' },
  gustLine: (label, hw, xw, side) => `gust: ${label} ${hw} kt / crosswind ${xw} kt from the ${side}`,
  variationLine: (min, max) => `crosswind between ${min} kt and ${max} kt with the wind variation`,
  sideLeft: 'left',
  sideRight: 'right',
  tokenUnrecognized: 'not recognised',
  tokens: {
    reportType: 'report type',
    corrected: 'corrected report',
    amended: 'amended report',
    delayed: 'delayed report',
    station: (icao) => `location indicator ${icao}`,
    observedAt: (d, h, m) => `day ${d}, ${h}:${m} UTC`,
    nil: 'report missing',
    auto: 'automated station',
    wind: 'wind',
    windVariation: 'wind direction variation',
    cavok: 'ceiling and visibility OK',
    visibility: 'horizontal visibility',
    visibilityMiles: 'visibility in statute miles',
    minimumVisibility: 'directional minimum visibility',
    rvr: 'runway visual range (RVR)',
    presentWeather: 'present weather',
    recentWeather: 'recent weather',
    cloudLayer: 'cloud layer',
    verticalVisibility: 'vertical visibility',
    skyInterpretation: 'sky interpretation',
    temperatureDewPoint: 'temperature and dew point',
    pressureHPa: 'QNH pressure in hectopascals',
    pressureInHg: 'pressure in inches of mercury',
    windShear: 'wind shear',
    seaState: 'sea temperature and state',
    runwayState: 'runway state',
    nosig: 'no significant change expected',
    trendStart: 'start of trend group',
    trendTime: 'trend time',
    nsw: 'no significant weather expected',
    remarks: 'start of remarks (RMK)',
    uncatalogued: 'remark (RMK) or uncatalogued group',
  },
  attribution: ['NOAA / Aviation Weather Center', 'DECEA / REDEMET', 'OurAirports (public domain, no accuracy guarantee)'],
  disclaimer: 'Metaria describes the conditions reported in the METAR. It does not calculate performance, compare against aircraft limits, or assess operational fitness.',
};

const es: ViewModelStrings = {
  blockTitles: { wind: 'Viento', visibility: 'Visibilidad', ceiling: 'Techo', weather: 'Tiempo presente', temperature: 'Temperatura', humidity: 'Humedad relativa', pressure: 'Presión', supplementary: 'Información suplementaria', trend: 'Tendencia' },
  descriptors: { MI: 'superficial', BC: 'en bancos', PR: 'parcial', DR: 'levantada por el viento', BL: 'soplada por el viento', SH: 'chubasco de', TS: 'tormenta con', FZ: 'engelante' },
  phenomena: { DZ: 'llovizna', RA: 'lluvia', SN: 'nieve', SG: 'granos de nieve', IC: 'cristales de hielo', PL: 'gránulos de hielo', GR: 'granizo', GS: 'granizo pequeño', UP: 'precipitación no identificada', BR: 'neblina', FG: 'niebla', FU: 'humo', VA: 'ceniza volcánica', DU: 'polvo', SA: 'arena', HZ: 'calima', PY: 'rociones', PO: 'remolinos de polvo', SQ: 'turbonada', FC: 'nube embudo/tornado', SS: 'tempestad de arena', DS: 'tempestad de polvo' },
  intensity: { LIGHT: 'débil', MODERATE: '', HEAVY: 'fuerte' },
  cloudAmount: { FEW: 'pocas nubes', SCT: 'nubes dispersas', BKN: 'nubosidad fragmentada', OVC: 'cielo cubierto', UNKNOWN: 'cantidad no determinada' },
  unidentifiedWeather: 'tiempo presente no identificado (sensor)',
  vicinity: 'en las proximidades',
  cloudBaseUnknown: 'altura de la base no determinada',
  cloudBaseAt: (ft) => `base a ${ft} ft`,
  cumulonimbus: ' — cumulonimbus',
  toweringCumulus: ' — cumulus congestus',
  windNotReported: 'no informado',
  calm: 'calma (00000)',
  windDirectionUnknown: 'dirección no determinada',
  windVariable: 'variable',
  windSpeedUnknown: 'velocidad no determinada',
  gustOf: (s, u) => `racha de ${s} ${u}`,
  varyingBetween: (a, b) => `variando entre ${a}° y ${b}°`,
  visibilityUnknown: 'no determinada',
  visibilityNotReported: 'no informada',
  convertedMeters: (m) => `${m} m (convertido)`,
  minimumVisibility: (m, d) => `mínima de ${m} m hacia ${d}`,
  noDirectionalVariation: 'estación sin variación direccional',
  ceilingFromVerticalVisibility: ' (a partir de la visibilidad vertical)',
  dewPoint: (c) => `punto de rocío ${c}°C`,
  humidityApproximate: 'aproximado — calculado a partir de temperatura y punto de rocío redondeados',
  convertedInHg: (v) => `${v} inHg (convertido)`,
  convertedHPa: (v) => `${v} hPa (convertido)`,
  windShearAllRunways: 'cizalladura en todas las pistas',
  windShearRunways: (r) => `cizalladura en la(s) pista(s) ${r}`,
  seaTemperature: (v) => `temperatura del mar ${v}`,
  seaTemperatureUnknown: 'no determinada',
  runwayClosedSnow: (r) => `pista ${r} cerrada por nieve/hielo (SNOCLO)`,
  runwayStateReported: (r) => `estado de la pista ${r} informado`,
  nosig: 'sin cambios significativos previstos (NOSIG)',
  trendFrom: (t) => `desde ${t}`,
  trendUntil: (t) => `hasta ${t}`,
  trendAt: (t) => `a las ${t}`,
  observedAtUnknown: 'instante no determinado (informe truncado)',
  observedApproximate: (d, h, m) => `día ${d}, ${h}:${m} UTC (fecha aproximada)`,
  ageUnknown: 'antigüedad desconocida',
  ageJustNow: 'ahora mismo',
  ageMinutes: (min) => (min === 1 ? 'hace 1 min' : `hace ${min} min`),
  headwindLabel: { proa: 'de frente', cauda: 'de cola' },
  gustLine: (label, hw, xw, side) => `racha: ${label} ${hw} kt / cruzado ${xw} kt por la ${side}`,
  variationLine: (min, max) => `cruzado entre ${min} kt y ${max} kt con la variación del viento`,
  sideLeft: 'izquierda',
  sideRight: 'derecha',
  tokenUnrecognized: 'no reconocido',
  tokens: {
    reportType: 'tipo de informe',
    corrected: 'informe corregido',
    amended: 'informe enmendado',
    delayed: 'informe retrasado',
    station: (icao) => `indicador de localidad ${icao}`,
    observedAt: (d, h, m) => `día ${d}, ${h}:${m} UTC`,
    nil: 'informe ausente',
    auto: 'estación automática',
    wind: 'viento',
    windVariation: 'variación de dirección del viento',
    cavok: 'techo y visibilidad OK',
    visibility: 'visibilidad horizontal',
    visibilityMiles: 'visibilidad en millas terrestres',
    minimumVisibility: 'visibilidad mínima direccional',
    rvr: 'alcance visual de pista (RVR)',
    presentWeather: 'tiempo presente',
    recentWeather: 'tiempo reciente',
    cloudLayer: 'capa de nubes',
    verticalVisibility: 'visibilidad vertical',
    skyInterpretation: 'interpretación del cielo',
    temperatureDewPoint: 'temperatura y punto de rocío',
    pressureHPa: 'presión QNH en hectopascales',
    pressureInHg: 'presión en pulgadas de mercurio',
    windShear: 'cizalladura del viento',
    seaState: 'temperatura y estado del mar',
    runwayState: 'estado de la pista',
    nosig: 'sin cambios significativos previstos',
    trendStart: 'inicio de grupo de tendencia',
    trendTime: 'hora de la tendencia',
    nsw: 'sin tiempo significativo previsto',
    remarks: 'inicio de las observaciones suplementarias (RMK)',
    uncatalogued: 'observación suplementaria (RMK) o grupo no catalogado',
  },
  attribution: ['NOAA / Aviation Weather Center', 'DECEA / REDEMET', 'OurAirports (dominio público, sin garantía de exactitud)'],
  disclaimer: 'Metaria describe las condiciones informadas en el METAR. No calcula rendimiento, no compara con límites de la aeronave ni evalúa la aptitud operacional.',
};

const TABLES: Record<Locale, ViewModelStrings> = { 'pt-BR': ptBR, 'pt-PT': ptPT, en, es };

/** Idioma inválido cai no padrão — `settings.json` é editável à mão. */
export function viewModelStringsFor(locale: Locale): ViewModelStrings {
  return TABLES[resolveLocale(locale)];
}
