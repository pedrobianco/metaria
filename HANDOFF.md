# HANDOFF — contexto para retomar em outra máquina

> Cole este arquivo (ou peça para o Claude lê-lo) ao abrir uma sessão nova.
> Última atualização: **05/09/2026**.

---

## 1. O que é o projeto

Aplicação **de desktop para Windows (`.exe`)** que consulta o METAR de um aeroporto — por ICAO (`SBKP`) ou por nome/cidade (`Viracopos`, `Campinas`) — e apresenta a informação decodificada de forma visual, voltada a **simulação de voo**.

Nome do projeto: **Metaria**. Idioma padrão da interface: **pt-BR**.

**Não** calcula desempenho, **não** compara com limites de aeronave e **não** emite juízo sobre aptidão operacional. É consulta e simulação.

---

## 2. Como o trabalho é organizado (importante)

O projeto usa **SDD — Spec-Driven Development**. As specs em [`docs/sdd/`](docs/sdd/) são a fonte de verdade.

- Requisitos têm ID: `RF-<MOD>-<n>` funcional · `RNF-` não funcional · `CA-` critério de aceitação · `DEC-` decisão registrada.
- **Todo teste nomeia o ID que cobre** (ex.: `it('RF-RDR-15: RVR variável', ...)`).
- **`RNF-REP-5`: mudança de requisito altera a spec ANTES do código.** Spec desatualizada conta como bug.
- Commits em português, imperativo, citando ao menos um ID.

Isso já pegou dois bugs reais antes de virarem código (ver §6).

---

## 3. Decisões travadas — não reabrir sem motivo

| ID | Decisão |
|---|---|
| `DEC-1` | **Perfis de aeronave estão FORA do escopo.** Foram pesquisados (docs 02–05) e depois cortados pelo usuário. Não criar código, tipo ou teste de perfil. Um único ViewModel. |
| `DEC-2` | Sem cálculo de desempenho de decolagem/pouso. |
| `DEC-3` | Sem comparação com limites de aeronave. Os valores públicos são inconsistentes entre fontes — **não embutir nenhum limite no código**. |
| `DEC-4` | Sem TAF na v1. |
| `DEC-5` | **Desktop com Electron, não web.** Sem servidor HTTP, sem porta, sem CORS. |
| `DEC-6` | O renderer nunca acessa rede nem disco. Tudo passa pelo processo principal via IPC. |
| `DEC-7` | v1 sem assinatura digital — o aviso do SmartScreen é documentado, não escondido. |
| `DEC-8` | Sem auto-update; só aviso de versão nova. |

Releases: tag `v*` no GitHub gera os dois `.exe` e publica uma Release com checksums ([SDD-15](docs/sdd/SDD-15-ci-e-releases.md)). O CI de qualidade (`ci.yml`) já roda; o `release.yml` entra na F11. Atribuição dos commits configurada em `.claude/settings.json` para sair só com o autor.

Stack: **TypeScript + Electron**, monorepo com npm workspaces. Alternativa descartada: Tauri (exe ~10 MB contra ~120 MB, mas exigiria toolchain Rust). Trocar afetaria só SDD-10 e SDD-14 — o `core` não mudaria.

---

## 4. Estado atual

| Fase | Escopo | Estado |
|---|---|---|
| F0 | Monorepo, TypeScript, Vitest | ✅ |
| F1 | Tipos, normalização, tokenizer | ✅ |
| F2 | Motor de leitores | ✅ |
| F3 | Todos os 22 leitores de grupo | ✅ |
| F4 | Validação + corpus + fuzzing | 🚧 **parcial** |
| F5 | Diretório e resolver de aeroportos | ⬜ |
| F6 | Enrichment + componentes de vento | ⬜ |
| F7 | Regras de destaque | ⬜ |
| F8 | Weather gateway | ⬜ |
| F9 | Processo principal + IPC | ⬜ |
| F10 | ViewModel + interface | ⬜ |
| F11 | Empacotamento `.exe` + workflow de release (SDD-15) | ⬜ |

```bash
npm install
npm test              # 146 testes
npm run coverage      # linhas 99,6 % · ramos 89,5 %
npm run typecheck
```

**O que falta em F4:** `scripts/fetch-corpus.ts` para baixar milhares de METARs reais do AWC e congelar em `fixtures/corpus/`, mais o gate de "0 exceções em 50k informes". As propriedades e o fuzzing já rodam (1.500 execuções por invariante + 2.000 entradas adversariais), mas contra entradas geradas, não contra corpus real.

**Próximo passo sugerido:** F5 + F6 juntos — é onde o software começa a produzir algo visível (buscar "Campinas" e ver componentes de vento na pista 15).

---

## 5. Mapa do repositório

```
docs/
  01-estudo-metar.md ......... especificação do METAR pela ICA 105-16 (DECEA)
  02..05 ..................... estudo Airbus — HISTÓRICO, escopo cortado por DEC-1
  06..12 ..................... arquitetura, dados, fontes, UI, testes, roadmap, fontes
  sdd/SDD-00..SDD-14 ......... AS SPECS. Fonte de verdade.
packages/
  core/ ...................... IMPLEMENTADO. Puro, "dependencies": {}, sem I/O.
    src/types.ts ............. SDD-01
    src/normalize.ts ......... SDD-02
    src/tokenizer.ts ......... SDD-02
    src/reader.ts ............ SDD-03 (contrato + finalize)
    src/engine.ts ............ SDD-03 (máquina de estados)
    src/readers/*.ts ......... SDD-04 (22 leitores)
    src/validate.ts .......... SDD-05 (20 regras)
    src/parse.ts ............. entrada pública: parseMetar()
    test/*.test.ts ........... 146 testes
```

Pacotes ainda não criados: `airports`, `gateway`, `viewmodel`, `desktop`, `web`.

---

## 6. Achados da pesquisa que mudam decisões técnicas

Estes custaram tempo para descobrir. Não redescobrir.

1. **O vento do METAR é VERDADEIRO; o designador de pista é MAGNÉTICO.** (ICA 105-16, 3.2.5.1: *"direção média verdadeira"*.) Em SBKP, a pista **15** tem rumo verdadeiro **128°** — usar "150" daria **22° de erro** no vento cruzado. O cálculo tem que usar rumo verdadeiro.
2. **Fontes divergem no referencial.** OurAirports dá `le_heading_degT` (verdadeiro); o endpoint `airport` do AWC dá `alignment` (magnético). O repositório de pistas **precisa declarar `headingRef` por valor**.
3. **A API do AWC não envia CORS** — verificado. Foi o que tornou o backend obrigatório no desenho web, e é o que o Electron resolve de graça.
4. **Os campos decodificados do AWC são *lossy*** (devolve `visib: "6+"` para SBKP em CAVOK). **Parsear sempre o `rawOb`**; usar o decodificado só como oráculo de teste.
5. **METAR = média de 10 min; ATIS = média de 2 min**, e o ATIS é magnético. (Flight Safety Foundation, ALAR BN 8.6.) A interface deve dizer isso, porque o usuário vai comparar com o ATIS do simulador.
6. **A ICA 105-16 registra que o Brasil não adota tendência nem estado de pista** — confirmado empiricamente (SBKP/SBGR sem `NOSIG`; LFPG/RJTT com). O parser precisa dos dois casos.
7. **ROPS está certificado em todas as famílias Airbus** (A380 out/2009, A320 ago/2013, A330 2015, básico no A350). Relevante só como registro de que "diferença plausível" pode ser falsa.

### Bugs que a regra "spec antes do código" pegou

- `SDD-01` exigia `observedAt` obrigatório. Informe truncado não tem hora e inventar seria mentir → virou opcional (`RF-MOD-7`).
- `SDD-04` mandava guardar `M00` como `-0`. Mas `JSON.stringify(-0) === "0"` quebraria `CA-MOD-1` → agora guarda `0` e registra `W_TEMP_NEGATIVE_ZERO` em `diagnostics`. **O teste falhou nisso antes da correção.**

---

## 7. Fontes de dados (todas testadas ao vivo em 04/09/2026)

| Fonte | Chave | Papel |
|---|---|---|
| `https://aviationweather.gov/api/data/metar?ids={icao}&format=json` | não | Primária global. 100 req/min, histórico 30 d, `max-age=60`, **sem CORS** |
| `https://api-redemet.decea.mil.br/mensagens/metar/{icao}?api_key=…` | sim, gratuita | Primária para Brasil (oficial DECEA), histórico desde 2003 |
| `https://tgftp.nws.noaa.gov/data/observations/metar/stations/{icao}.TXT` | não | Fallback simples, texto puro |
| `https://davidmegginson.github.io/ourairports-data/airports.csv` e `runways.csv` | não | Aeroportos e pistas. Domínio público, atualização noturna |

Verificado: SBKP → `name: "Viracopos International Airport"`, `municipality: "Campinas"`, `iata: VCP`; pistas `15` (128° T) e `33` (308° T). O campo `keywords` do OurAirports é o que faz `"Cumbica"` resolver para SBGR — precisa entrar no índice.

---

## 8. Armadilhas do parser já resolvidas (há teste para cada)

`BKN///` altura desconhecida · `//////CB` · `VV///` · `MPS` e `KMH` · `P99KT` · `M00` ≠ `00` · `1 1/2SM` em dois tokens · `M1/4SM` versus `M00` · `0400NW` visibilidade mínima direcional · `R24L/CLRD62` (estado de pista) versus `R24L/0600U` (RVR) · `NDV` · RVR variável e em pés · `WS ALL RWY` em três tokens · `R/SNOCLO` · terminador `=` e cabeçalho WMO · virada de mês na reconstrução da data · grupo desconhecido no meio do informe.

---

## 9. Regras de produto que não podem ser quebradas

- **Nenhuma mensagem afirma aptidão operacional.** "Teto baixo" sim; "aproximação insegura" nunca. Há um teste de catálogo previsto (`CA-HL-1`) que proíbe os termos.
- Todo valor derivado é rotulado como derivado ("29.99 inHg (convertido)", "~68 % (aproximado)").
- Campo desconhecido vira texto explícito, nunca branco: `BKN///` → *"nublado, altura da base não determinada"*.
- Atribuição visível: NOAA/AWC, DECEA/REDEMET, OurAirports (domínio público, sem garantia de exatidão).

---

## 10. Para retomar

1. `npm install && npm test` — deve dar 146 verdes.
2. Ler [`docs/sdd/SDD-13-repositorio-e-execucao.md`](docs/sdd/SDD-13-repositorio-e-execucao.md) para a ordem das fases e a definição de pronto.
3. Ler a spec da fase que for atacar.
4. Se algum requisito precisar mudar: **altera a spec primeiro**, depois o código, depois o teste que nomeia o ID.
