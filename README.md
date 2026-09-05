# Metaria

Aplicação de desktop para Windows que consulta e decodifica METAR, voltada a simulação de voo.
Informe o ICAO (`SBKP`) ou o nome do aeroporto (`Viracopos`, `Campinas`) e veja a meteorologia decodificada.

> Retomando o projeto em outra máquina? Comece por [HANDOFF.md](HANDOFF.md).

**Estado atual: F0–F3 concluídas — o parser METAR está implementado e testado.**

| Fase | Escopo | Estado |
|---|---|---|
| F0 | Monorepo, TypeScript, Vitest | ✅ |
| F1 | Tipos, normalização, tokenizer | ✅ |
| F2 | Motor de leitores | ✅ |
| F3 | Todos os leitores de grupo | ✅ |
| F4 | Validação, corpus real, fuzzing | 🚧 validação e propriedades feitas; falta o corpus congelado |
| F5–F11 | Aeroportos, enrichment, destaques, gateway, IPC, UI, `.exe` | ⬜ |

```bash
npm install && npm test
```

**146 testes · cobertura de linhas 99,6 % · 0 exceções em modo LENIENT.**

**Decisões tomadas (04/09/2026):** **aplicação de desktop para Windows, distribuída como `.exe`** (`DEC-5`) · TypeScript + Electron · perfis de aeronave **fora do escopo** (`DEC-1`) · execução começa pelo parser METAR.

## Specs (SDD — Spec-Driven Development)

Fonte de verdade da implementação. Código sem requisito rastreável não entra.

| Spec | Módulo |
|---|---|
| [SDD-00](docs/sdd/SDD-00-visao-e-principios.md) | Visão, escopo, princípios, convenção de IDs |
| [SDD-01](docs/sdd/SDD-01-modelo-de-dados.md) | Modelo de dados |
| [SDD-02](docs/sdd/SDD-02-normalizacao-e-tokenizer.md) | Normalização e tokenizer |
| [SDD-03](docs/sdd/SDD-03-motor-de-leitores.md) | Motor de leitores de grupo |
| [SDD-04](docs/sdd/SDD-04-leitores-de-grupo.md) | Especificação de cada leitor |
| [SDD-05](docs/sdd/SDD-05-validacao-e-diagnosticos.md) | Validação e diagnósticos |
| [SDD-06](docs/sdd/SDD-06-enrichment.md) | Derivações e componentes de vento |
| [SDD-07](docs/sdd/SDD-07-regras-de-destaque.md) | Motor de regras de destaque |
| [SDD-08](docs/sdd/SDD-08-airport-directory.md) | Diretório e resolver de aeroportos |
| [SDD-09](docs/sdd/SDD-09-weather-gateway.md) | Gateway de provedores |
| [SDD-10](docs/sdd/SDD-10-processo-principal-e-ipc.md) | Processo principal (Electron) e contrato IPC |
| [SDD-11](docs/sdd/SDD-11-ui-viewmodel.md) | ViewModel e interface (renderer) |
| [SDD-12](docs/sdd/SDD-12-testes.md) | Testes e critérios globais |
| [SDD-13](docs/sdd/SDD-13-repositorio-e-execucao.md) | Estrutura do repo e ordem de execução (F0–F11) |
| [SDD-14](docs/sdd/SDD-14-empacotamento-e-distribuicao.md) | Empacotamento e distribuição (`.exe`) |

## Estudo de base

| # | Documento | Conteúdo |
|---|---|---|
| 01 | [Estudo do METAR](docs/01-estudo-metar.md) | Especificação completa do código FM 15, grupo a grupo, com base na ICA 105-16 (DECEA) |
| 02 | [Airbus A320 Family](docs/02-airbus-a320-family.md) | Onde a meteorologia aparece no cockpit; campos relevantes; PERF APPR |
| 03 | [Airbus A350](docs/03-airbus-a350.md) | KCCU/MFD, OIS, VD, OANS, ROPS, BTV — e o que **não** difere |
| 04 | [Airbus A380](docs/04-airbus-a380.md) | Origem do paradigma KCCU/MFD/OANS/BTV; RDR-4000 |
| 05 | [Comparação entre aeronaves](docs/05-comparacao-aeronaves.md) | Matriz de diferenças **comprovadas** — mantido como registro; camada de perfis fora do escopo por `DEC-1` |
| 06 | [Arquitetura](docs/06-arquitetura.md) | Camadas, parser, componentes de vento, motor de regras, resolver |
| 07 | [Modelo de dados](docs/07-modelo-de-dados.md) | `NormalizedObservation`, `EnrichedObservation`, `AircraftWeatherProfile` |
| 08 | [Fontes de dados](docs/08-fontes-de-dados.md) | AWC/NOAA, REDEMET, TGFTP, OurAirports — limites, CORS, cache |
| 09 | [UI/UX](docs/09-ui-ux.md) | Fluxo, layout, adaptação por aeronave |
| 10 | [Estratégia de testes](docs/10-estrategia-de-testes.md) | 50 casos obrigatórios, *property-based*, teste de diferença entre perfis |
| 11 | [Roadmap](docs/11-roadmap.md) | 8 etapas entregáveis |
| 12 | [Fontes e questões abertas](docs/12-fontes-e-questoes-abertas.md) | Níveis de confiança, o que não foi confirmado, decisão de stack pendente |

## Escopo

Consulta e interpretação meteorológica para **simulação e consulta**. Não calcula desempenho, não compara com limites de aeronave como julgamento de aptidão e não substitui documentação operacional.
