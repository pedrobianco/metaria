# SDD-06 — Enrichment (derivações)

Pacote `@metar/core`, `src/enrich/`. Puro. Toda saída é marcada como derivada. `RNF-GEN-4`

```ts
export function enrich(
  obs: NormalizedObservation,
  ctx: { airport?: ResolvedAirport; runways?: Runway[]; now: Date }
): EnrichedObservation;
```

## Derivações diretas

| ID | Campo | Regra |
|---|---|---|
| `RF-ENR-1` | `ceiling` | Base da camada `BKN` ou `OVC` mais baixa com altura conhecida; se ausente e houver `verticalVisibilityFt`, usa-o com `fromVerticalVisibility=true`. Camada com `baseFt` desconhecido **não** vira teto. |
| `RF-ENR-2` | `lowestCloudFt` | Menor `baseFt` conhecido entre todas as camadas. |
| `RF-ENR-3` | `hasConvectiveCloud` | Alguma camada com `type` `CB` ou `TCU`. |
| `RF-ENR-4` | `visibilityMeters` | Normaliza SM → m (`1 SM = 1609.344 m`). Preserva o qualificador. |
| `RF-ENR-5` | `spreadC` | `temperatureC − dewPointC`, só se ambos conhecidos. |
| `RF-ENR-6` | `relativeHumidityPct` | Magnus: `e(T)=6.112·exp(17.67·T/(T+243.5))`; `UR=100·e(Td)/e(T)`. **Rotulada como aproximada** — T e Td vêm arredondados ao grau inteiro. |
| `RF-ENR-7` | `pressure.hPa` / `pressure.inHg` | Ambos preenchidos; `1 inHg = 33.8639 hPa`; `convertedFrom` indica qual foi lido. |
| `RF-ENR-8` | `pressureAltitudeFt` | `elev + 30·(1013.25 − QNH_hPa)`. Exige elevação do aeroporto. |
| `RF-ENR-9` | `densityAltitudeFt` | `PA + 120·(OAT − ISA)`, `ISA = 15 − 2·(PA/1000)`. |
| `RF-ENR-10` | `ageMinutes` / `stale` | Diferença para `ctx.now`; `stale` quando > 75 min. |
| `RF-ENR-11` | `flightCategory` | VFR: teto > 3000 ft **e** vis > 5 SM · MVFR: 1000–3000 ft ou 3–5 SM · IFR: 500–<1000 ft ou 1–<3 SM · LIFR: < 500 ft ou < 1 SM. **Rotulada como classificação norte-americana (FAA/AWC)**, não OACI. |

## Componentes de vento

```ts
export function windComponents(
  windDirTrue: number, speed: number, runwayHeadingTrue: number
): { headwind: number; crosswind: number; side: 'LEFT' | 'RIGHT' };
```

- `RF-ENR-12` `θ = normalizeTo180(windDirTrue − runwayHeadingTrue)`; `headwind = V·cos θ`; `crosswind = V·sin θ`. `headwind < 0` é vento de cauda; sinal de `crosswind` dá o lado (`> 0` direita).
- `RF-ENR-13` **Referencial obrigatoriamente verdadeiro.** O vento do METAR é verdadeiro (ICA 3.2.5.1) e o designador de pista é magnético. O leitor de pistas fornece `headingRef`; se for `MAGNETIC`, converter com a declinação antes de calcular e marcar `headingRef='MAGNETIC_CONVERTED'`.
- `RF-ENR-14` `VRB`: não calcular componente único. Devolver `indeterminate:'VRB'` e o pior caso `crosswind = V`.
- `RF-ENR-15` Rajada: calcular um segundo conjunto com `gust` e devolver em `gust`.
- `RF-ENR-16` Grupo `dddVddd`: calcular nos dois extremos e devolver `variationRange { minCrosswindKt, maxCrosswindKt }`.
- `RF-ENR-17` `speedQualifier='ABOVE'` (P99) propaga para os componentes como "≥".
- `RF-ENR-18` Calma: todos os componentes = 0.
- `RF-ENR-19` Sem dados de pista: `runwayComponents = []`; a interface oferece entrada manual de rumo.
- `RF-ENR-20` Valores arredondados para o nó inteiro **apenas na apresentação**; o modelo guarda o valor real.
- `DEC-3` Nenhuma comparação com limites de aeronave.

## Critérios de aceitação

- `CA-ENR-1` SBKP, pista 15 (rumo verdadeiro 128°), vento `10006KT`: proa ≈ +5,4 kt, cruzado ≈ 2,6 kt pela esquerda. Conferido à mão.
- `CA-ENR-2` Vento `VRB08KT` em qualquer pista: `indeterminate === 'VRB'` e `crosswind === 8`.
- `CA-ENR-3` `23018G29KT` devolve `mean` e `gust` distintos.
- `CA-ENR-4` `BKN///` não produz teto.
- `CA-ENR-5` `Q1016` produz `inHg ≈ 29.99` com `convertedFrom === 'hPa'`.
- `CA-ENR-6` 20 casos calculados à mão cobrindo proa, cauda, cruzado à esquerda e à direita, e o eixo exato (θ = 0 e θ = 180).
