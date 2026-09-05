/**
 * SDD-01 — Modelo de dados.
 *
 * Três estados por campo (RNF-GEN-3):
 *   presente      → o valor
 *   ausente       → `undefined` (grupo omitido do informe)
 *   desconhecido  → `UNKNOWN`  (grupo presente com barras `///`)
 */

// ---------------------------------------------------------------- tipos base

export type FieldSource = 'PARSED' | 'CAVOK' | 'DERIVED' | 'DEFAULT';

/** RF-MOD-1 — sensor presente mas sem leitura (`///` na norma, ICA 3.2.4). */
export interface Unknown {
  readonly unknown: true;
}

export const UNKNOWN: Unknown = Object.freeze({ unknown: true });

export type Maybe<T> = T | Unknown | undefined;

/** RF-MOD-2 */
export function isUnknown(v: unknown): v is Unknown {
  return typeof v === 'object' && v !== null && (v as Unknown).unknown === true;
}

/** RF-MOD-2 — verdadeiro só quando há um valor real utilizável. */
export function isPresent<T>(v: Maybe<T>): v is T {
  return v !== undefined && !isUnknown(v);
}

/** RF-MOD-2 — devolve o valor ou `undefined` (ausente e desconhecido colapsam). */
export function valueOf<T>(v: Maybe<T>): T | undefined {
  return isPresent(v) ? v : undefined;
}

export type SpeedUnit = 'KT' | 'MPS' | 'KMH';
export type PressureUnit = 'hPa' | 'inHg';
export type ParseMode = 'LENIENT' | 'STRICT';

export type Cardinal = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

// ------------------------------------------------------------------ métricos

export interface ObservedAt {
  dayOfMonth: number;
  hourUtc: number;
  minuteUtc: number;
  /** ISO-8601. RF-RDR-7 */
  resolvedUtc?: string;
  resolutionConfidence: 'EXACT' | 'INFERRED';
}

export interface Wind {
  /** Graus VERDADEIROS — ICA 3.2.5.1. */
  direction: Maybe<number>;
  /** VRB — ICA 3.2.5.2. */
  variable: boolean;
  /** 00000 — ICA 3.2.5.4. */
  calm: boolean;
  speed: Maybe<number>;
  gust?: number;
  /** P99 — ICA 3.2.5.6. */
  speedQualifier?: 'ABOVE';
  gustQualifier?: 'ABOVE';
  unit: SpeedUnit;
  /** dndndnVdxdxdx — ICA 3.2.5.3, sentido horário. */
  variation?: { from: number; to: number };
  source: FieldSource;
}

export interface Visibility {
  value: Maybe<number>;
  unit: 'M' | 'SM';
  qualifier?: 'GREATER_OR_EQUAL' | 'LESS_THAN';
  /** NDV — estação automática sem variação direcional. */
  directionalVariation?: 'NDV';
  /** VNVNVNVNDV — ICA 3.2.6.2. */
  minimum?: { value: number; direction: Cardinal };
  source: FieldSource;
}

export interface RvrGroup {
  runway: string;
  value: Maybe<number>;
  variableTo?: number;
  unit: 'M' | 'FT';
  /** P (acima do máximo) / M (abaixo do mínimo) — ICA 3.2.7.5. */
  qualifier?: 'ABOVE' | 'BELOW';
  tendency?: 'U' | 'D' | 'N';
}

export type Intensity = 'LIGHT' | 'MODERATE' | 'HEAVY';

export type Descriptor = 'MI' | 'BC' | 'PR' | 'DR' | 'BL' | 'SH' | 'TS' | 'FZ';

export type Phenomenon =
  // precipitação
  | 'DZ' | 'RA' | 'SN' | 'SG' | 'IC' | 'PL' | 'GR' | 'GS' | 'UP'
  // obscurecedor
  | 'BR' | 'FG' | 'FU' | 'VA' | 'DU' | 'SA' | 'HZ' | 'PY'
  // outros
  | 'PO' | 'SQ' | 'FC' | 'SS' | 'DS';

export interface WeatherGroup {
  raw: string;
  intensity?: Intensity;
  /** VC — ICA 3.2.8.10. */
  proximity: boolean;
  descriptor?: Descriptor;
  phenomena: Phenomenon[];
  /** grupo REw'w' — ICA 3.2.13.2. */
  recent: boolean;
  /** `//` em estação automática. */
  unknown?: true;
}

export type CloudAmount = 'FEW' | 'SCT' | 'BKN' | 'OVC' | 'UNKNOWN';

export interface CloudLayer {
  amount: CloudAmount;
  /** Faixa de oitavos: FEW [1,2], SCT [3,4], BKN [5,7], OVC [8,8]. */
  oktas?: [number, number];
  baseFt: Maybe<number>;
  /** Só convectivas significativas — ICA 3.2.9.1.3.1. */
  type?: 'CB' | 'TCU' | 'UNKNOWN';
}

export type CloudInterpretation = 'NSC' | 'NCD' | 'SKC' | 'CLR' | 'CAVOK';

export interface Pressure {
  value: Maybe<number>;
  unit: PressureUnit;
  /** RF-MOD-4 — o grupo original, para reconstrução exata. */
  asCoded: string;
}

export interface RunwayState {
  runway: string;
  raw: string;
  snoclo?: boolean;
  cleared?: boolean;
}

export interface Supplementary {
  recentWeather: WeatherGroup[];
  windShear?: { allRunways: boolean; runways: string[] };
  sea?: { temperatureC?: Maybe<number>; state?: Maybe<number>; waveHeightDm?: number };
  runwayState: RunwayState[];
}

export interface TrendForecast {
  wind?: Wind;
  visibility?: Visibility;
  cavok?: boolean;
  weather: WeatherGroup[];
  clouds: CloudLayer[];
  cloudInterpretation?: 'NSC';
  verticalVisibilityFt?: Maybe<number>;
}

export interface Trend {
  kind: 'NOSIG' | 'BECMG' | 'TEMPO';
  /** "HHMM" — ICA 3.2.14.3. */
  from?: string;
  till?: string;
  at?: string;
  /** NSW — ICA 3.2.14.13. */
  noSignificantWeather?: boolean;
  forecast?: TrendForecast;
}

export interface ParseWarning {
  code: string;
  message: string;
  token?: string;
}

export interface Diagnostics {
  unrecognized: { token: string; index: number }[];
  warnings: ParseWarning[];
  /** RF-ENG-9 */
  strictModeWouldFail: boolean;
}

// ------------------------------------------------------------- raiz do modelo

export interface NormalizedObservation {
  /** RNF-GEN-5 — texto original, byte a byte. */
  raw: string;
  reportType: 'METAR' | 'SPECI';
  modifiers: {
    corrected: boolean;
    amended: boolean;
    automated: boolean;
    missing: boolean;
  };
  /** RF-MOD-7 — ausente em informe truncado. */
  station?: { icao: string };
  observedAt?: ObservedAt;

  wind?: Wind;
  visibility?: Visibility;
  cavok: boolean;
  rvr: RvrGroup[];
  weather: WeatherGroup[];
  clouds: CloudLayer[];
  cloudInterpretation?: CloudInterpretation;
  verticalVisibilityFt?: Maybe<number>;
  temperatureC?: Maybe<number>;
  dewPointC?: Maybe<number>;
  pressure?: Pressure;

  supplementary: Supplementary;
  /** RF-MOD-5 — a norma permite mais de um grupo de tendência. */
  trends: Trend[];
  /** RF-MOD-6 — sem interpretação na v1. */
  remarks?: { raw: string };

  diagnostics: Diagnostics;
}

/** Faixa de oitavos por quantidade — ICA 3.2.9.1.1.1. */
export const OKTAS: Readonly<Record<Exclude<CloudAmount, 'UNKNOWN'>, [number, number]>> =
  Object.freeze({
    FEW: [1, 2],
    SCT: [3, 4],
    BKN: [5, 7],
    OVC: [8, 8],
  });
