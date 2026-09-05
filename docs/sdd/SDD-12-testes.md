# SDD-12 — Testes e critérios globais

## Camadas

| Camada | Ferramenta | Escopo |
|---|---|---|
| Unitário | Vitest | Cada `RF-*` tem ao menos um teste que **nomeia o ID** |
| Propriedade | fast-check | Invariantes do parser |
| Golden | Vitest + snapshots | Corpus real congelado |
| Fuzzing | fast-check + corpus semeado | Robustez |
| Contrato | Vitest + respostas gravadas | Provedores do gateway |
| Integração | Vitest sobre os *handlers* do main | Contrato IPC, gateway *mockado* |
| E2E | Playwright (`_electron`) | Fluxo de interface no app empacotado |
| Empacotamento | Script de verificação no CI | Artefatos, tamanho, abertura offline |

- `RNF-TST-1` **Nenhum teste acessa a rede.** Provedores usam respostas gravadas em `fixtures/providers/`. O E2E roda com a rede interceptada, o que também prova `CA-IPC-6`.
- `RNF-TST-2` O corpus real é **congelado e versionado**; testes não dependem do tempo. `ctx.now` é sempre injetado.

## Corpus

- `RF-TST-1` `scripts/fetch-corpus.ts` baixa da AWC uma amostra ampla (todas as regiões OACI, com `hours=` para variação) e grava em `fixtures/corpus/*.txt` com a data da coleta.
- `RF-TST-2` Os **50 casos obrigatórios** ficam em `fixtures/cases/` — um arquivo por caso, com o METAR, o ID do requisito coberto e o resultado esperado.

### Os 50 casos

METAR normal · CAVOK · VRB · grupo `dddVddd` · rajada · calmaria · `P99KT` · `MPS` · visibilidade baixa · visibilidade mínima direcional · `SM` inteiro, fracionário e `1 1/2SM` · `M1/4SM` · `NDV` · RVR simples · RVR múltiplo com `P` e `M` · RVR variável · RVR em pés · `RA` e `-RA` · `+SHRA` · `TS`, `TSRA`, `+TSRAGR`, `VCTS` · `FG`, `MIFG`, `BCFG`, `PRFG`, `FZFG` · `SN`, `+SN`, `SN BLSN`, `SG` · `DU`, `BLSA`, `+DS`, `PO` · três camadas de nuvens · `CB` · `TCU` · `BKN///` · `//////CB` · `VV002` · `VV///` · `NSC` · `NCD` · `SKC` · `CLR` · temperatura negativa · **`M00`** · `Q1016` · `Q0995` · `A2991` · `AUTO` · `COR` · `SPECI` · `NIL` · `RERA`/`RETS`/`REFZRA` · `WS R15` · `WS ALL RWY` · `W15/S2` · `R24L/CLRD62` · `R/SNOCLO` · `NOSIG` · `BECMG FM…TL…` · `TEMPO` · `NSW` · RMK dos EUA · RMK nacional · sensores todos inoperantes · terminador `=` e cabeçalho WMO · **grupo desconhecido no meio** · virada de mês · informe truncado.

## Propriedades

| ID | Invariante |
|---|---|
| `CA-TST-1` | **Nunca lança** em LENIENT, para qualquer string, inclusive binário. |
| `CA-TST-2` | `raw` preservado byte a byte. |
| `CA-TST-3` | Idempotência: parsear duas vezes dá resultado idêntico. |
| `CA-TST-4` | **Conservação de tokens**: consumidos + `unrecognized` = total. `CA-ENG-2` |
| `CA-TST-5` | Desempenho: p95 < 1 ms por METAR. |
| `CA-TST-6` | *Round-trip*: METAR sintético gerado a partir de um modelo válido, parseado, devolve o modelo. |
| `CA-TST-7` | `pressure.asCoded` reconstrói o grupo original. |

## Metas de qualidade (gate de CI)

| Métrica | Meta | Ação se falhar |
|---|---|---|
| Exceções em LENIENT sobre o corpus | **0** | build vermelho |
| Tokens não reconhecidos sobre o corpus | **< 0,5 %** | build vermelho |
| Cobertura de linhas de `@metar/core` | **≥ 95 %** | build vermelho |
| Cobertura dos demais pacotes | ≥ 80 % | build vermelho |
| Warnings de validação sobre o corpus | medido e publicado | regressão > 20 % falha |
| `RF-*` sem teste que nomeie o ID | **0** | build vermelho (`scripts/check-traceability.ts`) |

## Rastreabilidade

- `RF-TST-3` `scripts/check-traceability.ts` varre os SDD, extrai todos os `RF-*` e `RNF-*`, varre os nomes de teste e falha se algum requisito não tiver cobertura.
- `RF-TST-4` O relatório de rastreabilidade é publicado como artefato de CI.

## Validação cruzada

- `RF-TST-5` Job **semanal e não bloqueante** compara o parser com AVWX e/ou CheckWX sobre amostra fresca. Divergências viram *issues* para triagem manual — o terceiro também pode estar errado.
