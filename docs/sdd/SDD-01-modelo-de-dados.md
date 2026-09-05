# SDD-01 — Modelo de dados

Pacote `@metar/core`, arquivo `src/types.ts`. Sem dependências.

## Tipos base

```ts
export type FieldSource = 'PARSED' | 'CAVOK' | 'DERIVED' | 'DEFAULT';
export interface Unknown { readonly unknown: true }
export type Maybe<T> = T | Unknown | undefined;
export const UNKNOWN: Unknown = { unknown: true };
export type SpeedUnit      = 'KT' | 'MPS' | 'KMH';
export type DistanceUnit   = 'M' | 'SM' | 'FT';
export type PressureUnit   = 'hPa' | 'inHg';
export type Cardinal = 'N'|'NE'|'E'|'SE'|'S'|'SW'|'W'|'NW'|'NDV';
export type ParseMode = 'LENIENT' | 'STRICT';
```

- `RF-MOD-1` `Maybe<T>` distingue **ausente** (`undefined`) de **desconhecido** (`UNKNOWN`, vindo de `///`). `RNF-GEN-3`.
- `RF-MOD-2` Helpers exportados: `isUnknown(v)`, `isPresent(v)`, `valueOf(v)`.

## `NormalizedObservation`

```ts
export interface NormalizedObservation {
  raw: string;
  reportType: 'METAR' | 'SPECI';
  modifiers: { corrected: boolean; amended: boolean; automated: boolean; missing: boolean };
  station?: { icao: string };
  observedAt?: ObservedAt;      // ausente em informe truncado — RF-MOD-7
  wind?: Wind;
  visibility?: Visibility;
  cavok: boolean;
  rvr: RvrGroup[];
  weather: WeatherGroup[];
  clouds: CloudLayer[];
  cloudInterpretation?: 'NSC' | 'NCD' | 'SKC' | 'CLR' | 'CAVOK';
  verticalVisibilityFt?: Maybe<number>;
  temperatureC?: Maybe<number>;
  dewPointC?: Maybe<number>;
  pressure?: Pressure;
  supplementary: Supplementary;
  trends: Trend[];
  remarks?: { raw: string };
  diagnostics: Diagnostics;
}
```

```ts
export interface ObservedAt {
  dayOfMonth: number; hourUtc: number; minuteUtc: number;
  resolvedUtc?: string;                       // ISO-8601
  resolutionConfidence: 'EXACT' | 'INFERRED';
}

export interface Wind {
  direction: Maybe<number>;                   // graus VERDADEIROS
  variable: boolean;                          // VRB
  calm: boolean;                              // 00000
  speed: Maybe<number>;
  gust?: number;
  speedQualifier?: 'ABOVE';                   // P99
  gustQualifier?: 'ABOVE';
  unit: SpeedUnit;
  variation?: { from: number; to: number };   // dddVddd
  source: FieldSource;
}

export interface Visibility {
  value: Maybe<number>;
  unit: 'M' | 'SM';
  qualifier?: 'GREATER_OR_EQUAL' | 'LESS_THAN';
  directionalVariation?: 'NDV';
  minimum?: { value: number; direction: Cardinal };
  source: FieldSource;
}

export interface RvrGroup {
  runway: string;                             // "24L"
  value: Maybe<number>;
  variableTo?: number;
  unit: 'M' | 'FT';
  qualifier?: 'ABOVE' | 'BELOW';              // P | M
  tendency?: 'U' | 'D' | 'N';
}

export type Intensity = 'LIGHT' | 'MODERATE' | 'HEAVY';
export type Descriptor = 'MI'|'BC'|'PR'|'DR'|'BL'|'SH'|'TS'|'FZ';
export type Phenomenon =
  | 'DZ'|'RA'|'SN'|'SG'|'IC'|'PL'|'GR'|'GS'|'UP'
  | 'BR'|'FG'|'FU'|'VA'|'DU'|'SA'|'HZ'|'PY'
  | 'PO'|'SQ'|'FC'|'SS'|'DS';

export interface WeatherGroup {
  raw: string;
  intensity?: Intensity;
  proximity: boolean;                         // VC
  descriptor?: Descriptor;
  phenomena: Phenomenon[];
  recent: boolean;                            // grupo RE*
  unknown?: true;                             // "//"
}

export interface CloudLayer {
  amount: 'FEW'|'SCT'|'BKN'|'OVC'|'UNKNOWN';
  oktas?: [number, number];                   // FEW → [1,2]
  baseFt: Maybe<number>;
  type?: 'CB' | 'TCU' | 'UNKNOWN';
}

export interface Pressure {
  value: Maybe<number>;
  unit: PressureUnit;
  asCoded: string;                            // "Q1016" | "A2991"
}

export interface Supplementary {
  recentWeather: WeatherGroup[];
  windShear?: { allRunways: boolean; runways: string[] };
  sea?: { temperatureC?: Maybe<number>; state?: Maybe<number>; waveHeightDm?: number };
  runwayState: RunwayState[];
}

export interface RunwayState {
  runway: string; raw: string;
  snoclo?: boolean; cleared?: boolean;        // SNOCLO | CLRD
}

export interface Trend {
  kind: 'NOSIG' | 'BECMG' | 'TEMPO';
  from?: string; till?: string; at?: string;  // "HHMM"
  noSignificantWeather?: boolean;             // NSW
  forecast?: TrendForecast;
}
export interface TrendForecast {
  wind?: Wind; visibility?: Visibility; cavok?: boolean;
  weather: WeatherGroup[]; clouds: CloudLayer[];
  cloudInterpretation?: 'NSC';
  verticalVisibilityFt?: Maybe<number>;
}

export interface Diagnostics {
  unrecognized: { token: string; index: number }[];
  warnings: { code: string; message: string; token?: string }[];
  strictModeWouldFail: boolean;
}
```

## Requisitos

- `RF-MOD-3` **CAVOK não é um booleano isolado.** Quando presente, o parser preenche `visibility = { value: 10000, unit:'M', qualifier:'GREATER_OR_EQUAL', source:'CAVOK' }`, `clouds = []`, `cloudInterpretation = 'CAVOK'`, `weather = []`, e mantém `cavok: true`. Ref. ICA 3.2.10.
- `RF-MOD-4` `pressure.asCoded` preserva o grupo original; conversões só existem no enrichment (SDD-06). Ref. ICA 3.2.12.
- `RF-MOD-5` `trends` é **lista** — a norma permite mais de um grupo de tendência.
- `RF-MOD-6` `remarks.raw` guarda tudo após `RMK` sem interpretação. Parsers de RMK são plugins futuros. Ref. ICA 3.2.15.
- `RF-MOD-7` `station` e `observedAt` são **opcionais**: um informe truncado (`METAR SBKP 0402`) não tem hora, e o parser não pode inventar uma. A ausência é registrada em `diagnostics`.
- `RNF-MOD-1` Todos os tipos são `readonly`-friendly e serializáveis em JSON sem perda.

## Critérios de aceitação

- `CA-MOD-1` `JSON.parse(JSON.stringify(obs))` é estruturalmente igual a `obs`.
- `CA-MOD-2` Para `BKN///`, a camada tem `amount:'BKN'` e `baseFt: UNKNOWN` — nunca `undefined` nem `0`.
- `CA-MOD-3` Para um METAR sem grupo de vento, `obs.wind === undefined`.
