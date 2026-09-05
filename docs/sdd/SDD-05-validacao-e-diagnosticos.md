# SDD-05 — Validação e diagnósticos

Arquivo: `core/src/validate.ts`. Roda **após** o motor, sobre a observação montada. Nunca altera dados; só acrescenta `diagnostics.warnings`.

## Princípio

`RNF-VAL-1` Validação **não corrige** e **não rejeita**. METARs reais violam a norma; o software informa, não conserta.

## Regras de combinação da Tabela 4678

| ID | Regra | Código do warning |
|---|---|---|
| `RF-VAL-1` | No máximo 1 descritor por grupo `w'w'` (NOTA 5) | `W4678_MULTI_DESCRIPTOR` |
| `RF-VAL-2` | `MI`, `BC`, `PR` só com `FG` (NOTA 6) | `W4678_DESCRIPTOR_SCOPE` |
| `RF-VAL-3` | `DR`, `BL` só com `DU`, `SA`, `SN` (NOTA 7) | `W4678_DESCRIPTOR_SCOPE` |
| `RF-VAL-4` | `SH` só com `RA`, `SN`, `GS`, `GR` (NOTA 9) | `W4678_DESCRIPTOR_SCOPE` |
| `RF-VAL-5` | `TS` isolado ou com `RA`, `SN`, `GS`, `GR` (NOTA 10) | `W4678_DESCRIPTOR_SCOPE` |
| `RF-VAL-6` | `FZ` só com `FG`, `DZ`, `RA` (NOTA 11) | `W4678_DESCRIPTOR_SCOPE` |
| `RF-VAL-7` | `VC` só com `TS`,`DS`,`SS`,`FG`,`FC`,`SH`,`PO`,`BLDU`,`BLSA`,`BLSN`,`VA` (NOTA 12) | `W4678_VC_SCOPE` |
| `RF-VAL-8` | Intensidade só em precipitação, pancada/trovoada, tempestade de poeira/areia e nuvem funil (3.2.8.4) | `W4678_INTENSITY_SCOPE` |

## Coerência entre grupos

| ID | Regra | Código |
|---|---|---|
| `RF-VAL-9` | `FG` sem `MI`/`BC`/`PR`/`VC` exige visibilidade < 1.000 m (3.2.8.14) | `W_VIS_FG` |
| `RF-VAL-10` | `BR` exige visibilidade entre 1.000 e 5.000 m (3.2.8.13) | `W_VIS_BR` |
| `RF-VAL-11` | `FU`,`HZ`,`DU`,`SA` exigem visibilidade ≤ 5.000 m (3.2.8.12) | `W_VIS_LITHO` |
| `RF-VAL-12` | RVR presente sugere visibilidade < 2.000 m (3.2.7.1) | `W_RVR_CONTEXT` |
| `RF-VAL-13` | `CAVOK` com qualquer grupo de nuvem, tempo presente ou RVR é contradição (3.2.10) | `W_CAVOK_CONFLICT` |
| `RF-VAL-14` | Ponto de orvalho maior que a temperatura | `W_DEWPOINT_ABOVE_TEMP` |
| `RF-VAL-15` | Camadas de nuvem fora de ordem crescente de altura (3.2.9.1.4 NOTA) | `W_CLOUD_ORDER` |
| `RF-VAL-16` | RVR fora de ordem crescente (3.2.7.2) | `W_RVR_ORDER` |
| `RF-VAL-17` | Rajada não excede a média em ≥ 10 kt (3.2.5.5) | `W_GUST_THRESHOLD` |
| `RF-VAL-18` | Grupo de variação de direção com velocidade média < 3 kt (3.2.5.3) | `W_WIND_VARIATION_CONTEXT` |
| `RF-VAL-19` | QNH fora da faixa plausível 850–1100 hPa | `W_QNH_RANGE` |
| `RF-VAL-20` | Visibilidade métrica fora da escala normativa (3.2.6.3) | `W_VIS_SCALE` |

## Severidade e efeito

- `RF-VAL-21` Todo warning tem `code`, `message` em pt-BR e, quando aplicável, `token`.
- `RF-VAL-22` Warnings **não** afetam `unrecognized` nem impedem o resultado.
- `RF-VAL-23` `diagnostics.strictModeWouldFail = unrecognized.length > 0 || warnings.length > 0`.

## Critérios de aceitação

- `CA-VAL-1` `FZSN` gera `W4678_DESCRIPTOR_SCOPE` e ainda assim produz o grupo parseado.
- `CA-VAL-2` `CAVOK BKN020` gera `W_CAVOK_CONFLICT` e mantém ambos os dados no modelo.
- `CA-VAL-3` Sobre o corpus real congelado, a taxa de warnings é medida e publicada no relatório de CI; regressão acima de 20 % falha o build.
