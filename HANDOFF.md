# HANDOFF — contexto para retomar em outra máquina

> Cole este arquivo (ou peça para o Claude lê-lo) ao abrir uma sessão nova.
> Última atualização: **06/09/2026**.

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
| F4 | Validação + corpus + fuzzing | ✅ |
| F5 | Diretório e resolver de aeroportos | ✅ |
| F6 | Enrichment + componentes de vento | ✅ |
| F7 | Regras de destaque | ✅ |
| F8 | Weather gateway | ✅ |
| F9 | Processo principal + IPC | ✅ |
| F10 | ViewModel + interface | ✅ |
| F11 | Empacotamento `.exe` + workflow de release (SDD-15) | 🚧 |

```bash
npm install
npm test              # 146 testes
npm run coverage      # linhas 99,6 % · ramos 89,5 %
npm run typecheck
```

**F4 fechada em 06/09/2026.** `scripts/fetch-corpus.ts` baixa um corpus real da AWC (achado §6.8: a API tem teto de ~400 linhas por chamada, então o script varre dezenas de lotes pequenos) — a coleta atual tem 8.193 METAR/SPECI reais únicos em `fixtures/corpus/` (gitignorado, "50k" do rascunho anterior era aspiracional, não uma meta com ID). `packages/core/test/corpus.test.ts` roda 0-exceções, <0,5% não reconhecidos e a regressão de 20% de `CA-VAL-3` sobre esse corpus — só localmente (`npm run fetch-corpus` antes de `npm test`); pula sem falhar quando o corpus não existe, porque é gitignorado e nenhum teste pode tocar rede (`RNF-TST-1`). **Isso deixa uma lacuna real:** `RF-CI-3` (SDD-15) pede esse gate também no CI, mas hoje não há como sem violar `RNF-CI-1` (CI sem rede) ou versionar o corpus — falta decidir um cache (`actions/cache` ou similar) antes de fechar isso em CI.

`scripts/check-traceability.ts` (`RF-TST-3`) existe, roda no CI e publica `reports/traceability.json` como artefato (`RF-TST-4`). Gate por prefixo do ID (não por arquivo SDD — evita contar um requisito citado em prosa por outra spec como "pertencendo" a ela). Hoje: 0 exigidos faltando; 7 adiados com motivo documentado no próprio script (`DEFERRED`) — 4 são regra de processo humano ou de interface do GitHub, não testável por arquivo; `RF-TST-5` é o job semanal não bloqueante, propositalmente para F11+.

**F5 + F6 fechadas em 06/09/2026.** `@metar/airports` (índice de ~29.600 aeroportos e ~27.800 pistas gerado por `scripts/build-airport-index.ts`; resolver com busca exata, igualdade, prefixo e fuzzy por trigramas, com índice invertido — busca linear nos ~30 mil registros estourava os 5 ms de `RNF-APT-2`). `packages/core/src/enrich/` (SDD-06): teto, umidade, pressão, altitude-densidade, categoria de voo e componentes de vento por pista, incluindo VRB, rajada e `dddVddd`.

**Decisão de projeto:** `enrich` não importa `@metar/airports` — repete a forma de `Runway` localmente (`RunwayHeadingInput`) por compatibilidade estrutural, não por import, porque `core` tem que continuar com `dependencies: {}` (RNF-GEN-1/RNF-REP-2). Conversão de rumo magnético→verdadeiro (RF-ENR-13) aceita uma declinação como parâmetro opcional; sem declinação, não converte (não inventa um valor errado) — hoje isso não é um problema prático porque o índice de pistas já vem em `TRUE` direto do OurAirports (RF-APT-3), só importaria se a interface um dia aceitar rumo de pista digitado à mão (RF-ENR-19).

**F7 + F8 fechadas em 06/09/2026.** `core/src/highlights/`: 18 regras + a composta (RF-HL-14), configuráveis em `highlights.config.ts`, com o teste de catálogo (`CA-HL-1`) proibindo termos de aptidão operacional. `@metar/gateway`: cadeia AWC/REDEMET/tgftp com cache L1 (memória)/L2 (disco, escrita atômica), *circuit breaker*, *token bucket*, coalescência e retry com jitter — testado inteiramente com respostas gravadas (`fixtures/providers/`) e `fetch` injetável, nenhum teste toca rede.

**Pendência não verificada:** a resposta gravada da REDEMET (`fixtures/providers/redemet-sbkp.json`) é minha melhor suposição de formato — não tenho chave de API pra testar contra o serviço real. Se o formato divergir, é só ajustar `providers/redemet.ts` e a fixture; o resto da cadeia não depende disso.

**F9 + F10 fechadas em 06/09/2026; F11 parcial — ver abaixo.** `@metar/desktop` (main + preload + `shared/ipc.ts`), `@metar/viewmodel` (`buildViewModel`, decodificação de tokens, painel de pista) e `@metar/web` (React + Vite) — os três testados de verdade: `services.ts` com gateway mockado (309 testes no total), e a UI rodando ao vivo no navegador via `npm run dev -w @metar/web` com um `mock-bridge.ts` só de desenvolvimento (nunca entra em produção — `window.metar` real só existe dentro do Electron).

**Achados desta sessão que a próxima não deveria redescobrir:**

9. **O Node do próprio Electron carrega `main`/`preload` em modo "só apagar tipos"** — mais restrito que o `node` standalone: não aceita parâmetro-propriedade do TypeScript (`constructor(readonly x: T)`), porque isso não é apagável, é uma transformação de sintaxe. `packages/gateway/src/types.ts` e `packages/desktop/src/shared/ipc.ts` escrevem os campos por extenso de propósito.
10. **`@metar/web` precisa de `"node"` no próprio `types` do tsconfig**, mesmo sem usar nada de Node diretamente: o contrato `MetarBridge` (via `@metar/desktop/shared`) importa `ResolvedAirport` de `@metar/airports`, que puxa transitivamente `index-data.ts` (usa `node:fs`) pro mesmo programa de compilação do `web`. Sem isso, `tsc -p packages/web/tsconfig.json` falha em arquivos de OUTRO pacote com "Cannot find name 'node:fs'" — confunde, porque parece um erro do `airports`, mas é do `web`.
11. **`electron-builder` exige um `index.js` compilado como entrada do app** — não aceita `"main"` apontando para `.ts`, mesmo o Electron sabendo rodar `.ts` direto em dev (confirmado com `electron packages/desktop/src/main/index.ts`, que funciona). Solução: compila só `packages/desktop` (mais `core`/`airports`/`gateway`/`viewmodel`, que ele importa) com `tsconfig.build.json` (`rewriteRelativeImportExtensions: true` — feature do TS 7 pra reescrever `./foo.ts` como `./foo.js` no output) via `npm run build:desktop`, e aponta `electron-builder.yml`/`package.json.main` pro resultado em `packages-out/`. Os pacotes de domínio (core etc.) continuam sendo empacotados como `.ts` cru — só o `desktop` precisava virar `.js`.

**F11 — o que fechou e o que falta:**
- `electron-builder.yml`, `.github/workflows/release.yml` e os scripts `build`/`build:desktop`/`build:win` existem e o `npm run build` (typecheck + compilar desktop + `vite build`) roda limpo.
- **Falta um `build/icon.ico` de verdade** (16 a 256 px) — sem ele, `RF-PKG-7` não fecha; o electron-builder usa o ícone padrão do Electron.
- O primeiro `npx electron-builder --win` real estava rodando no fim desta sessão — conferir o resultado (`dist/win-unpacked`, os dois `.exe`, tamanhos contra `RNF-PKG-2`) antes de marcar `CA-PKG-1..6` como fechados.
- Tela "Sobre" (`RF-PKG-13`, `CA-PKG-6`) e o aviso de versão nova (`RF-REL-15..18`) ainda não foram implementados na UI.

**Build real conferido em 06/09/2026:** `npm run build:win` produziu os dois `.exe` de verdade — instalador 108 MB e portátil 108 MB (`RNF-PKG-2` pede ≤150 MB — passa), `dist/win-unpacked` em 377 MB (limite 400 MB — passa, mas perto). Não instalei nem rodei os `.exe` (ação com efeito real na máquina) — falta conferir `CA-PKG-2..4` manualmente.

**Rastreabilidade ficou pendente para F9–F11:** com os pacotes `desktop`/`viewmodel`/`web` agora existindo, `check-traceability` passou a exigir ~70 requisitos que ainda não têm teste nomeando o ID (`RF-IPC-*`, `RF-VM-*`, `RF-UI-*`, parte de `RF-GW-*`/`RF-HL-*`/`RF-ENR-*`/`RF-APT-*`). O comportamento em si está implementado e testado (309 testes, gateway com respostas gravadas, UI verificada ao vivo no navegador) — o que falta é a bookkeeping de citar cada ID no título do teste, no mesmo padrão que F1–F8 já seguem. `npm run check-traceability` lista exatamente quais.

**Próximo passo sugerido:** decidir entre (a) fechar a rastreabilidade de F9–F11 primeiro (mecânico, mas são ~70 itens) ou (b) seguir para os itens que faltam de fato em F11 (ícone, tela "Sobre", aviso de versão nova) e voltar à rastreabilidade depois.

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
8. **A API da AWC (`format=raw`) tem um teto de ~400 linhas por resposta**, verificado em 06/09/2026 — não importa a combinação de `ids=`/`hours=`, nunca passa disso, e ultrapassar o teto trunca silenciosamente. `fetch-corpus.ts` contorna isso varrendo dezenas de lotes pequenos (estações do OurAirports, `large`/`medium`, por região OACI) em vez de uma consulta ampla.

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
