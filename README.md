# Metaria

Aplicação de desktop para Windows que consulta, decodifica e apresenta **METAR** de forma visual — voltada a **simulação de voo**.

Você informa o ICAO (`SBKP`) ou o nome do aeroporto (`Viracopos`, `Campinas`), e o Metaria transforma isto:

```
METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016
```

em vento com componentes por pista, visibilidade, teto, temperatura, ponto de orvalho, QNH e destaques de condições — sem você precisar decorar o código.

> **Retomando o projeto em outra máquina?** Comece por **[HANDOFF.md](HANDOFF.md)**.

---

## Estado

**Parser, aeroportos, gateway, processo principal e interface implementados. Empacotamento em andamento.**

| Fase | Escopo | Estado |
|---|---|---|
| F0 | Monorepo, TypeScript, Vitest | ✅ |
| F1 | Tipos, normalização, tokenizer | ✅ |
| F2 | Motor de leitores de grupo | ✅ |
| F3 | Os 22 leitores de grupo | ✅ |
| F4 | Validação · corpus real · fuzzing | ✅ |
| F5 | Diretório e resolver de aeroportos | ✅ |
| F6 | Enrichment e componentes de vento | ✅ |
| F7 | Regras de destaque | ✅ |
| F8 | Weather gateway (provedores, cache) | ✅ |
| F9 | Processo principal e IPC | ✅ |
| F10 | ViewModel e interface | ✅ |
| F11 | Empacotamento `.exe` e workflow de release | 🚧 build real gerado; falta validar o `.exe` instalado |

**419 testes · rastreabilidade 0 requisitos faltando (`npm run check-traceability`) · 0 exceções em modo LENIENT.**

---

## Começando

Requer **Node 24+** — o projeto executa `.ts` direto (scripts e processo principal do Electron), apoiado no apaga-tipos nativo do Node.

```bash
git clone https://github.com/pedrobianco/metaria.git && cd metaria && npm install
```

```bash
npm test
```

| Comando | Efeito |
|---|---|
| `npm test` | Suíte completa |
| `npm run test:watch` | Modo interativo |
| `npm run coverage` | Cobertura com os limiares do SDD-12 |
| `npm run typecheck` | `strict` + `exactOptionalPropertyTypes` |

O CI roda os três em cada push e PR. A partir da F11, uma tag `v*` gera os dois `.exe` e publica uma GitHub Release com os checksums — ver [SDD-15](docs/sdd/SDD-15-ci-e-releases.md). Histórico de versões em [CHANGELOG.md](CHANGELOG.md).

### Usando o parser

```ts
import { parseMetar } from '@metar/core';

const obs = parseMetar('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', {
  now: new Date(),          // o core nunca lê o relógio sozinho (RNF-GEN-1)
});

obs.wind;          // { direction: 100, speed: 6, unit: 'KT', variable: false, calm: false, ... }
obs.visibility;    // { value: 10000, qualifier: 'GREATER_OR_EQUAL', source: 'CAVOK' }
obs.pressure;      // { value: 1016, unit: 'hPa', asCoded: 'Q1016' }
obs.diagnostics;   // { unrecognized: [], warnings: [], strictModeWouldFail: false }
```

O parser **nunca lança** em modo `LENIENT` (padrão), qualquer que seja a entrada. Tokens desconhecidos e violações da norma vão para `diagnostics`, e o parsing continua. `STRICT` existe só para testes e ferramentas de validação.

---

## Como o projeto é construído

Metaria usa **SDD — Spec-Driven Development**. As specs em [`docs/sdd/`](docs/sdd/) são a fonte de verdade; o código as implementa.

- Requisitos têm identificador: `RF-` funcional · `RNF-` não funcional · `CA-` critério de aceitação · `DEC-` decisão registrada.
- **Todo teste nomeia o ID que cobre** — `it('RF-RDR-15: RVR variável', ...)`.
- **Mudança de requisito altera a spec ANTES do código** (`RNF-REP-5`). Spec desatualizada conta como bug.
- Commits em português, imperativo, citando ao menos um ID.

Não é cerimônia: a regra já pegou dois defeitos reais antes de virarem código —
`observedAt` obrigatório num informe truncado (viraria hora inventada), e guardar `M00` como `-0`
(que `JSON.stringify` transforma em `0`, quebrando a igualdade estrutural exigida por `CA-MOD-1`).

---

## Arquitetura

```
        ┌─────────────────────────────┐
        │  Renderer (React)           │  só interface, sem rede e sem disco
        └──────────────┬──────────────┘
                       │ IPC tipado (contextBridge)
        ┌──────────────▼──────────────┐
        │  Processo principal (Node)  │
        │  ┌───────────────────────┐  │
        │  │ Presentation          │  │  → WeatherViewModel
        │  ├───────────────────────┤  │
        │  │ Enrichment            │  │  teto · UR · componentes de vento · regras
        │  ├───────────────────────┤  │
        │  │ METAR Parser  ✅      │  │  puro, 0 dependências
        │  ├───────────────────────┤  │
        │  │ Weather Gateway       │  │  provedores · cache · breaker
        │  └───────────────────────┘  │
        └─────────────────────────────┘
                  Airport Directory (índice embarcado, offline)
```

**Invariante:** a interface nunca importa o `NormalizedObservation`. Se precisar, é sinal de que uma regra vazou de camada.

### Pacotes

| Pacote | Responsabilidade | Estado |
|---|---|---|
| `@metar/core` | Parser, enrichment, regras. **Puro**: sem I/O, `"dependencies": {}` | ✅ parser |
| `@metar/airports` | Índice e resolver de aeroportos, pistas com referencial declarado | ⬜ |
| `@metar/gateway` | Provedores de METAR, cache, resiliência | ⬜ |
| `@metar/viewmodel` | `NormalizedObservation` → `WeatherViewModel` | ⬜ |
| `@metar/desktop` | Electron: processo principal, preload, contrato IPC | ⬜ |
| `@metar/web` | React (renderer) | ⬜ |

### Dentro do parser

```
texto bruto
  → normalize()    remove cabeçalho WMO, "=" final, controles; preserva o original
  → tokenize()     divide por espaço, com deslocamentos para realce na UI
  → runReaders()   máquina de estados sobre leitores ordenados
  → validate()     Tabela 4678 e coerência entre grupos
  → NormalizedObservation + Diagnostics
```

O parsing **não é posicional** — a norma manda omitir o grupo inteiro quando o elemento não ocorre (ICA 105-16, 3.2 NOTA 4). O motor percorre leitores em ordem canônica com índice monotônico, o que também desambigua tokens de mesma forma em posições diferentes.

---

## Documentação

### Specs (fonte de verdade)

| Spec | Módulo |
|---|---|
| [SDD-00](docs/sdd/SDD-00-visao-e-principios.md) | Visão, escopo, princípios, convenção de IDs |
| [SDD-01](docs/sdd/SDD-01-modelo-de-dados.md) | Modelo de dados |
| [SDD-02](docs/sdd/SDD-02-normalizacao-e-tokenizer.md) | Normalização e tokenizer |
| [SDD-03](docs/sdd/SDD-03-motor-de-leitores.md) | Motor de leitores |
| [SDD-04](docs/sdd/SDD-04-leitores-de-grupo.md) | Especificação de cada leitor |
| [SDD-05](docs/sdd/SDD-05-validacao-e-diagnosticos.md) | Validação e diagnósticos |
| [SDD-06](docs/sdd/SDD-06-enrichment.md) | Derivações e componentes de vento |
| [SDD-07](docs/sdd/SDD-07-regras-de-destaque.md) | Motor de regras de destaque |
| [SDD-08](docs/sdd/SDD-08-airport-directory.md) | Diretório e resolver de aeroportos |
| [SDD-09](docs/sdd/SDD-09-weather-gateway.md) | Gateway de provedores |
| [SDD-10](docs/sdd/SDD-10-processo-principal-e-ipc.md) | Processo principal e IPC |
| [SDD-11](docs/sdd/SDD-11-ui-viewmodel.md) | ViewModel e interface |
| [SDD-12](docs/sdd/SDD-12-testes.md) | Testes e critérios globais |
| [SDD-13](docs/sdd/SDD-13-repositorio-e-execucao.md) | Estrutura do repo e ordem de execução |
| [SDD-14](docs/sdd/SDD-14-empacotamento-e-distribuicao.md) | Empacotamento e distribuição (`.exe`) |
| [SDD-15](docs/sdd/SDD-15-ci-e-releases.md) | Integração contínua e releases no GitHub |

### Pesquisa que fundamenta as specs

| Doc | Conteúdo |
|---|---|
| [01](docs/01-estudo-metar.md) | **Especificação completa do METAR**, grupo a grupo, pela ICA 105-16 (DECEA) |
| [02](docs/02-airbus-a320-family.md) · [03](docs/03-airbus-a350.md) · [04](docs/04-airbus-a380.md) · [05](docs/05-comparacao-aeronaves.md) | Estudo Airbus — **histórico**, escopo cortado por `DEC-1` |
| [06](docs/06-arquitetura.md) · [07](docs/07-modelo-de-dados.md) | Arquitetura e modelo de dados |
| [08](docs/08-fontes-de-dados.md) | Fontes de dados, limites, CORS, cache |
| [09](docs/09-ui-ux.md) · [10](docs/10-estrategia-de-testes.md) · [11](docs/11-roadmap.md) | Interface, testes, roadmap |
| [12](docs/12-fontes-e-questoes-abertas.md) | Fontes, níveis de confiança e o que **não** foi possível confirmar |

---

## Fontes de dados

Todas testadas ao vivo em 04/09/2026.

| Fonte | Chave | Papel |
|---|---|---|
| **NOAA / Aviation Weather Center** | não | Primária global. 100 req/min, histórico 30 dias, `max-age=60` |
| **REDEMET / DECEA** | cadastro gratuito | Primária para o Brasil (oficial), histórico desde 2003 |
| **NOAA TGFTP** | não | Fallback em texto puro |
| **OurAirports** | não | Aeroportos e pistas. Domínio público, atualização noturna |

Dois achados que mudaram o projeto:

- **A API do AWC não envia cabeçalhos CORS.** Foi o que tornaria um backend obrigatório num desenho web — e é o que o Electron resolve de graça, já que quem chama é o Node.
- **Os campos decodificados do AWC são *lossy*** (devolve `visib: "6+"` para SBKP em CAVOK). Por isso o Metaria **sempre parseia o texto bruto** e usa o decodificado de terceiros só como oráculo de teste.

---

## Detalhe técnico que vale conhecer

**O vento do METAR é referido ao norte VERDADEIRO; o designador de pista é MAGNÉTICO.**
A ICA 105-16 (3.2.5.1) é explícita: *"direção média verdadeira"*.

Em SBKP, a pista **15** tem rumo verdadeiro de **128°**. Calcular vento cruzado usando "150" — o que o designador sugere — introduz **22° de erro**. Pior: as fontes divergem entre si (OurAirports fornece rumo verdadeiro; o endpoint `airport` do AWC fornece magnético), então o repositório de pistas declara o referencial de cada valor e converte, em vez de assumir.

Vale saber também que **o METAR usa média de 10 minutos** e o ATIS, de 2 — quem compara com o ATIS do simulador vai notar a diferença.

---

## Decisões registradas

| ID | Decisão |
|---|---|
| `DEC-1` | **Perfis de aeronave fora do escopo.** Foram pesquisados e depois cortados. Um único ViewModel. |
| `DEC-2` | Sem cálculo de desempenho de decolagem ou pouso. |
| `DEC-3` | **Sem limites de aeronave embutidos no código** — os valores públicos são inconsistentes entre fontes. |
| `DEC-4` | Sem TAF na v1. |
| `DEC-5` | **Desktop com Electron**, não web. Sem servidor HTTP, sem porta, sem CORS. |
| `DEC-6` | O renderer nunca acessa rede nem disco. |
| `DEC-7` | v1 sem assinatura digital — o aviso do SmartScreen é documentado, não escondido. |
| `DEC-8` | Sem auto-update; apenas aviso de versão nova. |

Alternativa considerada e descartada: **Tauri** (executável de ~10 MB contra ~120 MB do Electron, mas exigiria toolchain Rust e dividiria a lógica entre duas linguagens). Trocar afetaria só SDD-10 e SDD-14 — o `core` não mudaria.

---

## Escopo e limites

Metaria é uma ferramenta de **consulta e simulação**.

Ele **não** calcula desempenho, **não** compara condições com limites de aeronave e **não** emite juízo sobre a viabilidade ou a segurança de uma operação. As mensagens descrevem condições meteorológicas — *"teto baixo"*, *"vento cruzado de 18 kt na pista 15"* — e nunca aptidão operacional. Há um teste de catálogo previsto (`CA-HL-1`) que proíbe explicitamente esses termos na interface.

**Não substitui documentação operacional nem fontes oficiais de meteorologia aeronáutica.**

---

## Créditos

Dados meteorológicos: **NOAA / NWS Aviation Weather Center** e **DECEA / REDEMET**.
Dados de aeroportos e pistas: **OurAirports** — domínio público, sem garantia de exatidão.
Especificação do código METAR: **ICA 105-16 "Códigos Meteorológicos"**, DECEA / Comando da Aeronáutica, 2017 — transcrição brasileira do FM 15-XIV da OMM referendado pelo Anexo 3 da OACI.
