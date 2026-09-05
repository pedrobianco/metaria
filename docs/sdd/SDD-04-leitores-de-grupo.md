# SDD-04 — Especificação dos leitores de grupo

Um arquivo por família em `core/src/readers/`. Cada leitor cita o item da ICA 105-16.

## Cabeçalho — `readers/header.ts`

| ID | Leitor | Padrão | Regra |
|---|---|---|---|
| `RF-RDR-1` | `reportType` | `^(METAR|SPECI)$` | Opcional: feeds que separam por tipo omitem. Ausente ⇒ `reportType='METAR'`. ICA 3.2.1.1 |
| `RF-RDR-2` | `modifier` | `^(COR|AMD|RTD)$` | Antes ou depois da estação. ICA 3.2 NOTA 3 |
| `RF-RDR-3` | `station` | `^[A-Z][A-Z0-9]{3}$` | Indicador OACI. ICA 3.2.2 |
| `RF-RDR-4` | `dateTime` | `^(\d{2})(\d{2})(\d{2})Z$` | Dia, hora, minuto UTC. Validar dia 1–31, hora 0–23, minuto 0–59; fora da faixa ⇒ *warning*, não falha. ICA 3.2.3 |
| `RF-RDR-5` | `nil` | `^NIL$` | Marca `missing=true` e **encerra** o parsing do corpo. |
| `RF-RDR-6` | `auto` | `^AUTO$` | ICA 3.2.4 |

- `RF-RDR-7` **Resolução de data.** Candidatos: o dia informado no mês de `ctx.now`, no mês anterior e no seguinte. Escolher o mais próximo de `now` que não esteja mais de 15 min no futuro. `resolutionConfidence='INFERRED'`. Se o provedor fornecer o instante absoluto, o gateway o injeta e a confiança passa a `'EXACT'`.

## Vento — `readers/wind.ts`

- `RF-RDR-8` `wind`: `^(\d{3}|VRB|\/\/\/)(P?\d{2,3}|\/\/)(G(P?\d{2,3}))?(KT|MPS|KMH)$`
  - `VRB` ⇒ `variable=true`, `direction=undefined`. ICA 3.2.5.2
  - `///` ⇒ `direction=UNKNOWN`; `//` ⇒ `speed=UNKNOWN`.
  - `00000` ⇒ `calm=true`, direção e velocidade 0. ICA 3.2.5.4
  - Prefixo `P` ⇒ `speedQualifier='ABOVE'` (≥ 100 kt). ICA 3.2.5.6
  - `G` ⇒ `gust`. ICA 3.2.5.5
- `RF-RDR-9` `windVariation`: `^(\d{3})V(\d{3})$` — extremos em sentido horário. ICA 3.2.5.3. Só aceito imediatamente após o grupo de vento.

## Visibilidade — `readers/visibility.ts`

- `RF-RDR-10` `cavok`: `^CAVOK$` → aplica `RF-MOD-3`. ICA 3.2.10
- `RF-RDR-11` Métrica: `^(\d{4})(NDV)?$` — `9999` ⇒ `value=10000, qualifier='GREATER_OR_EQUAL'`. ICA 3.2.6.3
- `RF-RDR-12` Desconhecida: `^\/\/\/\/$` ⇒ `value=UNKNOWN`.
- `RF-RDR-13` Milhas terrestres, com **lookahead de dois tokens**:
  - `^(M|P)?(\d{1,2})$` seguido de `^(\d{1,2})\/(\d{1,2})SM$` ⇒ inteiro + fração (`1 1/2SM`);
  - senão `^(M|P)?((\d{1,2})\/(\d{1,2})|\d{1,2})SM$`.
  - `M` ⇒ `qualifier='LESS_THAN'`; `P` ⇒ `'GREATER_OR_EQUAL'`.
  - Se o *lookahead* falhar, o cursor volta com `seek` e o leitor recusa. `RF-TOK-3`
- `RF-RDR-14` `minimumVisibility`: `^(\d{4})(N|NE|E|SE|S|SW|W|NW)$` ⇒ `visibility.minimum`. ICA 3.2.6.2

## RVR — `readers/rvr.ts`

- `RF-RDR-15` `^R(\d{2}[LCR]?)\/([MP]?\d{3,4})(V([MP]?\d{3,4}))?(FT)?([UDN])?$`
  - `P`/`M` ⇒ `qualifier`. ICA 3.2.7.5
  - `V` ⇒ `variableTo`.
  - `FT` ⇒ `unit='FT'`; padrão `'M'`.
  - Tendência opcional. ICA 3.2.7.4.3
- `RF-RDR-16` Máximo 4 grupos. ICA 3.2.7.2

## Tempo presente — `readers/weather.ts`

- `RF-RDR-17` `^(-|\+|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+)$`, exigindo descritor **ou** ao menos um fenômeno.
- `RF-RDR-18` `^\/\/$` ⇒ grupo com `unknown:true`. ICA 3.2.4
- `RF-RDR-19` `-` ⇒ `LIGHT`; `+` ⇒ `HEAVY`; ausente ⇒ `MODERATE`; `VC` ⇒ `proximity=true` sem intensidade. ICA 3.2.8.4
- `RF-RDR-20` Fenômenos concatenados são separados em pares de duas letras, na ordem em que aparecem (`+TSRAGR` ⇒ descritor `TS`, fenômenos `['RA','GR']`).
- `RF-RDR-21` Máximo 3 grupos no corpo. ICA 3.2.8.1
- `RF-RDR-22` `recentWeather`: mesmo padrão prefixado por `RE`, **sem** intensidade, máximo 3, com `recent=true`. ICA 3.2.13.2
- `RF-RDR-23` `NSW` só é aceito dentro de tendência (SDD-04 §Tendência). ICA 3.2.14.13

## Nuvens — `readers/clouds.ts`

- `RF-RDR-24` `^(FEW|SCT|BKN|OVC|\/\/\/)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$`
  - Oitavos: FEW `[1,2]`, SCT `[3,4]`, BKN `[5,7]`, OVC `[8,8]`.
  - Altura = dígitos × 100 ft; `///` ⇒ `UNKNOWN`. ICA 3.2.9.1.5
  - `//////CB` é caso válido. ICA 3.2.9.1.6.1
- `RF-RDR-25` `^VV(\d{3}|\/\/\/)$` ⇒ `verticalVisibilityFt`. ICA 3.2.9.2
- `RF-RDR-26` `^(NSC|NCD|SKC|CLR)$` ⇒ `cloudInterpretation`, com `clouds` vazio. ICA 3.2.9.1.1.2 / 3.2.9.1.1.3
- `RF-RDR-27` Máximo 6 grupos (3 camadas + extras de CB/TCU). ICA 3.2.9.1.3

## Temperatura e pressão — `readers/atmosphere.ts`

- `RF-RDR-28` `^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$` — `M` ⇒ negativo. **`M00` denota um valor abaixo de zero arredondado (a norma cita −0,5 °C).** Como `-0` não sobrevive à serialização JSON (`JSON.stringify(-0) === "0"`, o que quebraria `CA-MOD-1`), o valor é armazenado como `0` e o fato é registrado em `diagnostics.warnings` com o código `W_TEMP_NEGATIVE_ZERO`. O texto bruto preserva a distinção. ICA 3.2.11.4
- `RF-RDR-29` `^Q(\d{4}|\/{4})$` ⇒ hPa; `^A(\d{4}|\/{4})$` ⇒ inHg com `value = dddd/100`. `asCoded` preserva o token. ICA 3.2.12

## Suplementares — `readers/supplementary.ts`

- `RF-RDR-30` `windShear`: `WS` + `ALL` + `RWY` (**três tokens**) ⇒ `allRunways=true`; ou `WS` + `R\d{2}[LCR]?` ⇒ pista na lista. ICA 3.2.13.3
- `RF-RDR-31` `sea`: `^W(M?\d{2}|\/\/)\/(S([\d\/])|H(\d{1,3}))$`. ICA 3.2.13.4
- `RF-RDR-32` `runwayState`: `^R(\d{2}[LCR]?|\d{2})\/(SNOCLO|CLRD\/\/|CLRD\d{2}|[\d\/]{6})$`, mais o caso especial `^R\/SNOCLO$`. Distinção do RVR: o RVR casa antes na ordem canônica **e** exige valor numérico de 3–4 dígitos após a barra. ICA 3.2.13.5

## Tendência — `readers/trend.ts`

- `RF-RDR-33` `^NOSIG$` ⇒ `Trend{kind:'NOSIG'}`. ICA 3.2.14.15
- `RF-RDR-34` `^(BECMG|TEMPO)$` inicia uma tendência; consome os tokens seguintes até `RMK`, outro `BECMG`/`TEMPO`, ou o fim.
- `RF-RDR-35` Qualificadores `^FM(\d{4})$`, `^TL(\d{4})$`, `^AT(\d{4})$`. ICA 3.2.14.3
- `RF-RDR-36` O restante da fatia é reprocessado por um **sub-motor** com o subconjunto de leitores `[wind, windVariation, cavok, visibility, weather, cloud]` mais `NSW`, produzindo `TrendForecast`. Reuso direto de SDD-03.

## Remarks — `readers/remarks.ts`

- `RF-RDR-37` `^RMK$` consome todos os tokens restantes; `remarks.raw` recebe a junção por espaço. Nenhuma interpretação na v1. ICA 3.2.15

## Critérios de aceitação

- `CA-RDR-1` Cada `RF-RDR-n` tem ao menos um teste unitário nomeando o ID.
- `CA-RDR-2` `M00/M02` produz `temperatureC === 0` **e** um warning `W_TEMP_NEGATIVE_ZERO`; `00/M02` produz `0` **sem** esse warning.
- `CA-RDR-3` `1 1/2SM` produz `value = 1.5, unit:'SM'` consumindo dois tokens.
- `CA-RDR-4` `R24L/CLRD62` vai para `runwayState`, e `R24L/0600U` vai para `rvr`.
