# 10 — Estratégia de testes

## 10.1 Camadas

| Camada | Tipo | Meta |
|---|---|---|
| Parser | unitário + *golden files* + *property-based* + *fuzzing* | cobertura ≥ 95 % de linhas; **0 exceções** em modo LENIENT |
| Enrichment | unitário com casos calculados à mão | fórmulas conferidas contra valores de referência |
| Perfis | **teste de diferença** (ver 10.4) | nenhuma diferença sem evidência |
| Resolver | unitário + casos de ambiguidade | "Viracopos", "Campinas", "SBKP" → SBKP |
| Gateway | contrato + falha simulada | *fallback*, *circuit breaker*, cache *stale* |
| E2E | Playwright | fluxo busca → painel → troca de aeronave/pista |

---

## 10.2 Corpus de testes do parser

Três origens combinadas:

1. **Casos normativos** escritos à mão a partir da ICA 105-16 — cada regra citada no documento 01 vira ao menos um caso.
2. **Corpus real congelado**: baixar via AWC uma amostra ampla (milhares de METARs de todas as regiões OACI, incluindo `hours=` para capturar variação sazonal) e **versionar** como *fixture*. Congelar evita testes que quebram porque o tempo mudou.
3. **Casos adversariais** gerados: truncamentos, tokens embaralhados, grupos duplicados, lixo aleatório.

### Casos obrigatórios (todos do enunciado, mais os descobertos na pesquisa)

| # | Caso | Exemplo |
|---|---|---|
| 1 | METAR normal | `METAR SBGR 040200Z 08004KT CAVOK 17/14 Q1017` |
| 2 | CAVOK | idem — verificar que gera vis ≥ 10 km + sem nuvens + sem fenômeno |
| 3 | Vento variável (VRB) | `VRB03KT` |
| 4 | Grupo de direção variável | `METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018 NOSIG` |
| 5 | Rajadas | `METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012` |
| 6 | Calmaria | `00000KT` |
| 7 | Vento ≥ 100 kt | `240P99KT` |
| 8 | Unidade MPS | `METAR UUEE 040230Z 24002MPS 220V280 9999 0400NW PRFG FEW001 11/10 Q1013 R24L/CLRD62 R24C/CLRD62 NOSIG RMK QBB050` |
| 9 | Visibilidade baixa | `0800` |
| 10 | Visibilidade mínima direcional | `9999 0400NW` (caso 8) |
| 11 | Visibilidade em SM | `10SM`, `1 1/2SM`, `M1/4SM` |
| 12 | NDV | `9999NDV` |
| 13 | RVR simples | `R15/0800N` |
| 14 | RVR múltiplo, P e M | `R09L/M0050 R09R/P2000U` |
| 15 | RVR variável | `R24/0600V1000U` |
| 16 | RVR em pés | `R04R/2000FT` |
| 17 | Chuva | `RA`, `-RA` |
| 18 | Chuva forte / pancada | `+SHRA` |
| 19 | Trovoada | `TS`, `TSRA`, `+TSRAGR`, `VCTS` |
| 20 | Nevoeiro | `FG`, `MIFG`, `BCFG`, `PRFG`, `FZFG` |
| 21 | Neve | `SN`, `+SN`, `SN BLSN`, `SG` |
| 22 | Poeira / areia | `DU`, `BLSA`, `+DS`, `PO` |
| 23 | Múltiplas camadas de nuvens | `FEW045 SCT150 BKN250` |
| 24 | CB | `SCT018CB` |
| 25 | TCU | `BKN025TCU` |
| 26 | Nuvem com barras | `BKN///`, `//////CB`, `FEW///CB` |
| 27 | Visibilidade vertical | `VV002`, `VV///` |
| 28 | NSC / NCD / SKC / CLR | cada um |
| 29 | Temperatura negativa | `M05/M12` |
| 30 | **`M00`** (−0,5 °C) | `M00/M02` — não pode virar 0 |
| 31 | QNH em hPa | `Q1016`, `Q0995` |
| 32 | Pressão em inHg | `A2991` |
| 33 | AUTO | caso 5 |
| 34 | COR | `METAR COR SBKP ...` |
| 35 | SPECI | `SPECI SBKP 041520Z ...` |
| 36 | NIL | `METAR SBKP 040200Z NIL` |
| 37 | Tempo recente | `RERA`, `RETS`, `REFZRA` |
| 38 | Cortante | `WS R15`, `WS ALL RWY` |
| 39 | Mar | `W15/S2`, `W15/H12` |
| 40 | Estado de pista | `R24L/CLRD62`, `R/SNOCLO` |
| 41 | NOSIG | caso 4 |
| 42 | BECMG / TEMPO | `BECMG FM1030 TL1130 25015G28KT`, `TEMPO 3000 SHRA BKN012` |
| 43 | NSW | `TEMPO NSW` |
| 44 | RMK dos EUA | `RMK AO2 SLP128 T02560222 $` |
| 45 | RMK nacional | `RMK QBB050` |
| 46 | Sensores inoperantes | `/////KT 0000 // ////// //////` |
| 47 | Terminador `=` e cabeçalho WMO | `SBBR 040200Z ... =` |
| 48 | **Grupo desconhecido no meio** | inserir `ZZZZ99` — o parser deve continuar e registrar em `unrecognized` |
| 49 | Virada de mês | informe do dia 31 recebido no dia 01 |
| 50 | Informe truncado | `METAR SBKP 0402` |

---

## 10.3 Testes baseados em propriedade e *fuzzing*

Propriedades verificadas com entradas geradas:

1. **Nunca lança** em modo LENIENT — qualquer string, inclusive lixo binário.
2. **`raw` preservado** byte a byte.
3. **Idempotência**: `parse(x)` chamado duas vezes dá o mesmo resultado.
4. **Round-trip**: gerar METAR sintético a partir de um modelo válido, parsear e comparar — o modelo deve voltar igual.
5. **Monotonicidade de tokens**: todo token do input ou foi consumido por um grupo, ou está em `unrecognized`. Nenhum token some silenciosamente.
6. **Conservação de unidades**: `pressure.asCoded` sempre reconstrói o grupo original.

Fuzzing contínuo em CI com corpus semeado pelo corpus real.

---

## 10.4 Teste de diferença entre perfis (requisito nº 3)

O teste central do projeto:

```
para cada par de perfis (P1, P2) e cada METAR do corpus:
    vm1 = build(P1, enriched)
    vm2 = build(P2, enriched)
    diff = deepDiff(vm1, vm2)
    para cada caminho em diff:
        assert existe ProfileDifference registrada cobrindo esse caminho
        assert essa ProfileDifference tem ≥ 1 EvidenceRef
```

Resultado esperado hoje, dado o documento 05: as únicas divergências permitidas são o bloco de condição de pista (A350/A380), o bloco de saída de pista (A350/A380), a nomenclatura do FMS e a promoção de severidade da convecção (A380). Qualquer outra divergência **quebra o build**.

---

## 10.5 Validação cruzada contínua

Job semanal em CI, **não bloqueante**, que compara nosso parser com decodificadores independentes (AVWX e/ou CheckWX) sobre uma amostra fresca. Divergências viram *issues* para triagem manual — nunca falha automática, já que o terceiro também pode estar errado.

---

## 10.6 Metas mensuráveis

| Métrica | Meta |
|---|---|
| Exceções em LENIENT sobre 50k METARs reais | **0** |
| Tokens não reconhecidos sobre corpus real | **< 0,5 %**, todos catalogados |
| Cobertura de linhas do pacote parser | **≥ 95 %** |
| Divergências de perfil sem evidência | **0** (build vermelho) |
| Tempo de parsing (p95) | **< 1 ms** por METAR |
