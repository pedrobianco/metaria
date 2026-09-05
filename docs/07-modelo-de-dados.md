# 07 — Modelo de dados proposto

## 7.1 Princípios

1. **Três estados por campo**: presente, **ausente** (grupo omitido) e **desconhecido** (`///` — sensor indisponível). O modelo do enunciado (`"gust": null`) não distingue os dois últimos. Aqui, ausente = campo `undefined`; desconhecido = `{ unknown: true }`.
2. **Unidade preservada como codificada.** Como QNH e altímetro são *truncados* na origem, converter e descartar o original perde informação. Guarda-se `{ value, unit, asCoded }` e as conversões são derivadas.
3. **Proveniência por campo** (`source`), para que CAVOK, valores derivados e defaults nunca se confundam com valores lidos.
4. **Separação rígida** entre `NormalizedObservation` (fatos), `EnrichedObservation` (derivações objetivas) e `WeatherViewModel` (apresentação).

---

## 7.2 `NormalizedObservation`

```ts
type FieldSource = 'PARSED' | 'CAVOK' | 'DERIVED' | 'DEFAULT';

interface Unknown { unknown: true; }
type Maybe<T> = T | Unknown | undefined;

interface NormalizedObservation {
  raw: string;
  reportType: 'METAR' | 'SPECI';
  corrected: boolean;               // COR
  automated: boolean;               // AUTO
  missing: boolean;                 // NIL

  station: { icao: string };

  observedAt: {
    dayOfMonth: number;
    hourUtc: number;
    minuteUtc: number;
    /** reconstruído com a hora de recepção; ver 7.5 */
    resolvedUtc?: string;           // ISO-8601
    resolutionConfidence: 'EXACT' | 'INFERRED';
  };

  wind?: {
    direction: Maybe<number>;       // graus VERDADEIROS, múltiplo de 10
    variable: boolean;              // VRB
    speed: Maybe<number>;
    gust?: number;
    speedQualifier?: 'ABOVE';       // P99KT
    unit: 'KT' | 'MPS' | 'KMH';
    variation?: { from: number; to: number };   // dndndnVdxdxdx
    source: FieldSource;
  };

  visibility?: {
    value: Maybe<number>;
    unit: 'M' | 'SM';
    qualifier?: 'GREATER_OR_EQUAL' | 'LESS_THAN';   // 9999 → GE ; M1/4SM → LT
    noDirectionalVariation?: boolean;               // NDV
    minimum?: { value: number; direction: CardinalDirection };
    source: FieldSource;
  };

  cavok: boolean;

  rvr: Array<{
    runway: string;                 // "24L"
    value?: number;
    variableTo?: number;            // 0600V1000
    unit: 'M' | 'FT';
    qualifier?: 'ABOVE' | 'BELOW';  // P / M
    tendency?: 'U' | 'D' | 'N';
  }>;

  weather: Array<{
    raw: string;                    // "+SHRA"
    intensity?: 'LIGHT' | 'MODERATE' | 'HEAVY';
    proximity: boolean;             // VC
    descriptor?: WeatherDescriptor; // MI BC PR DR BL SH TS FZ
    phenomena: WeatherPhenomenon[]; // ["SH","RA"] já separado
    recent: boolean;                // grupo RE*
  }>;

  clouds: Array<{
    amount: 'FEW' | 'SCT' | 'BKN' | 'OVC' | 'UNKNOWN';
    oktasRange?: [number, number];  // FEW → [1,2]
    baseFt: Maybe<number>;
    type?: 'CB' | 'TCU' | 'UNKNOWN';
  }>;
  /** interpretação quando não há grupos de nuvem */
  cloudInterpretation?: 'NSC' | 'NCD' | 'SKC' | 'CLR' | 'CAVOK';
  verticalVisibilityFt?: Maybe<number>;   // VV

  temperature?: Maybe<{ celsius: number }>;
  dewPoint?: Maybe<{ celsius: number }>;

  pressure?: {
    value: Maybe<number>;
    unit: 'hPa' | 'inHg';
    asCoded: string;                // "Q1016" | "A2991"
  };

  supplementary: {
    recentWeather: string[];                   // RE*
    windShear?: { allRunways: boolean; runways: string[] };
    sea?: { temperatureC?: number; state?: number; waveHeightDm?: number };
    runwayState: Array<{
      runway: string;
      raw: string;
      snoclo?: boolean;
      cleared?: boolean;                        // CLRD
    }>;
  };

  trend?: {
    kind: 'NOSIG' | 'BECMG' | 'TEMPO';
    from?: string; till?: string; at?: string;   // FM / TL / AT
    forecast?: Partial<NormalizedObservation>;   // subconjunto previsto
  };

  remarks?: { raw: string; parsed?: Record<string, unknown> };

  diagnostics: {
    unrecognized: Array<{ token: string; index: number }>;
    warnings: Array<{ code: string; message: string; token?: string }>;
    strictModeWouldFail: boolean;
  };
}
```

---

## 7.3 `EnrichedObservation` (derivações objetivas)

```ts
interface EnrichedObservation {
  observation: NormalizedObservation;
  airport: ResolvedAirport;

  ceiling?: { baseFt: number; amount: 'BKN' | 'OVC'; fromVerticalVisibility: boolean };
  lowestCloudFt?: number;
  hasConvectiveCloud: boolean;                 // CB ou TCU

  visibilityMeters?: number;                   // normalizado (SM → m)
  flightCategory?: 'VFR' | 'MVFR' | 'IFR' | 'LIFR';

  relativeHumidityPct?: number;                // Magnus a partir de T e Td
  spreadC?: number;                            // T − Td
  pressure: {
    hPa?: number; inHg?: number;               // ambos, marcando o convertido
    convertedFrom: 'hPa' | 'inHg';
  };
  pressureAltitudeFt?: number;
  densityAltitudeFt?: number;

  runwayComponents: Array<{
    runway: string;                            // "15"
    headingTrue: number;
    headingRef: 'TRUE' | 'MAGNETIC_CONVERTED';
    mean:  { headwindKt: number; crosswindKt: number; side: 'LEFT' | 'RIGHT' };
    gust?: { headwindKt: number; crosswindKt: number; side: 'LEFT' | 'RIGHT' };
    variationRange?: { minCrosswindKt: number; maxCrosswindKt: number };
    indeterminate?: 'VRB';
  }>;

  highlights: Array<{
    ruleId: string;
    severity: 'INFO' | 'ATENCAO' | 'DESTAQUE';
    category: string;
    message: string;
  }>;

  ageMinutes: number;
  stale: boolean;
}
```

### Fórmulas usadas

| Derivação | Fórmula | Observação |
|---|---|---|
| Umidade relativa | Magnus: `e(T) = 6.112·exp(17.67·T/(T+243.5))`, `UR = 100·e(Td)/e(T)` | Precisão limitada porque T e Td vêm arredondados ao grau inteiro — a UR derivada tem incerteza de vários pontos percentuais e deve ser rotulada como aproximada. |
| Categoria de voo | VFR: teto > 3.000 ft **e** vis > 5 SM · MVFR: 1.000–3.000 ft ou 3–5 SM · IFR: 500–<1.000 ft ou 1–<3 SM · LIFR: < 500 ft ou < 1 SM | Definição usada pelo AWC/FAA. **É uma classificação norte-americana**; deve ser rotulada como tal, não como categoria OACI. |
| Altitude-pressão | `PA = elev + 30·(1013.25 − QNH_hPa)` | aproximação padrão |
| Altitude-densidade | `DA = PA + 120·(OAT − ISA)`, `ISA = 15 − 2·(PA/1000)` | aproximação padrão |
| Conversão de pressão | `1 inHg = 33.8639 hPa` | marcar o valor convertido |

---

## 7.4 `AircraftWeatherProfile`

O perfil é **dado declarativo + poucos ganchos**, nunca uma cascata de `if`:

```ts
interface AircraftWeatherProfile {
  id: string;                       // "airbus.a320-family"
  displayName: string;              // "Airbus A320 Family"
  extends?: string;                 // herança de perfil

  units: {
    pressure: 'hPa' | 'inHg' | 'AS_REPORTED';
    windSpeed: 'KT' | 'MPS';
    visibility: 'M' | 'SM' | 'AS_REPORTED';
    altitude: 'FT';
    temperature: 'C';
  };

  /** ordem e agrupamento dos blocos exibidos */
  layout: Array<{
    blockId: BlockId;               // 'WIND' | 'VISIBILITY' | 'CEILING' | ...
    emphasis: 'PRIMARY' | 'SECONDARY' | 'COLLAPSED';
    group?: string;                 // "APPROACH" | "PERFORMANCE"
  }>;

  /** rótulos específicos do tipo, com fallback para o perfil pai */
  terminology: Partial<Record<TermKey, string>>;   // ex.: FMS_PAGE → "MCDU / PERF APPR"

  /** regras de destaque habilitadas e sua elevação de severidade */
  highlightPolicy: Array<{ ruleId: string; enabled: boolean; promoteTo?: Severity }>;

  /** diferenças em relação ao perfil pai — obrigatoriamente com evidência */
  differences: ProfileDifference[];
}
```

Perfis previstos na v1: `generic.transport`, `airbus.common`, `airbus.a320-family`, `airbus.widebody-modern`, `airbus.a350`, `airbus.a380`.

Extensão futura (B737, B787, B777, E190, A330, A340, A220) = **adicionar um arquivo de perfil**, sem tocar em parser, enrichment, gateway ou UI.

---

## 7.5 Reconstrução de data/hora

O METAR traz apenas `YYGGgg`. Algoritmo:

1. Partir de `receiptTime` (ou `now` em UTC).
2. Candidatos: o dia `YY` no mês corrente, no mês anterior e no mês seguinte.
3. Escolher o candidato mais próximo de `receiptTime` que **não esteja no futuro** por mais de 15 min (tolerância de relógio).
4. Marcar `resolutionConfidence = 'INFERRED'` sempre que a fonte não fornecer o instante absoluto.

Provedores que já entregam o instante (AWC devolve `obsTime` em epoch) permitem `EXACT` — preferir sempre.
