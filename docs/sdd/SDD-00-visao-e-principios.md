# SDD-00 — Visão, escopo e princípios

**Spec-Driven Development.** Cada documento `SDD-nn` é a fonte de verdade de um módulo. Código sem requisito rastreável não entra; requisito sem critério de aceitação não é requisito.

## Convenção de identificadores

| Prefixo | Significado |
|---|---|
| `RF-<MOD>-<n>` | Requisito funcional |
| `RNF-<MOD>-<n>` | Requisito não funcional |
| `CA-<MOD>-<n>` | Critério de aceitação (verificável por teste) |
| `DEC-<n>` | Decisão de arquitetura registrada |

Todo commit referencia ao menos um ID. Todo teste nomeia o ID que cobre.

## Índice das specs

| Spec | Módulo | Depende de |
|---|---|---|
| [SDD-00](SDD-00-visao-e-principios.md) | Visão, escopo, princípios | — |
| [SDD-01](SDD-01-modelo-de-dados.md) | Modelo de dados (`core/types`) | 00 |
| [SDD-02](SDD-02-normalizacao-e-tokenizer.md) | Normalização e tokenizer | 01 |
| [SDD-03](SDD-03-motor-de-leitores.md) | Motor de leitores de grupo | 01, 02 |
| [SDD-04](SDD-04-leitores-de-grupo.md) | Especificação de cada leitor | 03 |
| [SDD-05](SDD-05-validacao-e-diagnosticos.md) | Validação e diagnósticos | 04 |
| [SDD-06](SDD-06-enrichment.md) | Derivações e componentes de vento | 01 |
| [SDD-07](SDD-07-regras-de-destaque.md) | Motor de regras de destaque | 06 |
| [SDD-08](SDD-08-airport-directory.md) | Diretório e resolver de aeroportos | 01 |
| [SDD-09](SDD-09-weather-gateway.md) | Gateway de provedores | 01 |
| [SDD-10](SDD-10-processo-principal-e-ipc.md) | Processo principal e IPC | 06, 08, 09 |
| [SDD-11](SDD-11-ui-viewmodel.md) | ViewModel e interface | 10 |
| [SDD-12](SDD-12-testes.md) | Testes e critérios globais | todas |
| [SDD-13](SDD-13-repositorio-e-execucao.md) | Estrutura do repo e ordem de execução | todas |
| [SDD-14](SDD-14-empacotamento-e-distribuicao.md) | Empacotamento e distribuição (.exe) | 10, 13 |
| [SDD-15](SDD-15-ci-e-releases.md) | Integração contínua e releases no GitHub | 12, 13, 14 |

## Escopo

**Dentro:** **aplicação de desktop para Windows, distribuída como `.exe`**; consulta de METAR/SPECI por ICAO ou nome de aeroporto; parsing normativo completo; derivações objetivas (teto, umidade, componentes de vento por pista); destaques de condições; interface em pt-BR.

**Fora — decisões explícitas:**

- `DEC-1` **Perfis de aeronave estão fora do escopo.** Removidos por decisão do usuário em 04/09/2026. A camada de apresentação produz um único ViewModel. Nenhum código, tipo ou teste de perfil deve existir.
- `DEC-2` Sem cálculo de desempenho de decolagem/pouso.
- `DEC-3` Sem comparação com limites de aeronave e sem qualquer julgamento de aptidão operacional.
- `DEC-4` Sem TAF na v1 (previsto para depois — o parser deve permitir reuso dos leitores).
- `DEC-5` **Desktop, não web.** Decisão do usuário em 04/09/2026. Não existe servidor HTTP, porta aberta nem CORS: o processo principal do Electron faz a rede. A antiga SDD-10 (API HTTP) foi substituída por SDD-10 (Processo principal e IPC).
- `DEC-7` Sem assinatura digital na v1 — o aviso do SmartScreen é documentado, não escondido. Ver SDD-14.
- `DEC-8` Sem auto-update silencioso. O app **nunca** baixa nem instala nada por conta própria: avisa que há versão nova e, **se o usuário clicar**, baixa o instalador, confere o hash publicado e o abre — quem instala é o NSIS, com o usuário vendo. Revisado em 06/09/2026 (era "apenas aviso"); ver SDD-15 §4.

## Princípios de projeto

- `RNF-GEN-1` O pacote `core` é **puro**: sem I/O, sem rede, sem relógio global, **zero dependências de runtime**. O instante atual entra como parâmetro.
- `RNF-GEN-2` O parser **nunca lança exceção** em modo `LENIENT` (padrão), qualquer que seja a entrada.
- `RNF-GEN-3` Todo campo distingue três estados: **presente**, **ausente** e **desconhecido** (`///`).
- `RNF-GEN-4` Toda derivação é rotulada como derivada; nenhum valor calculado se confunde com valor lido.
- `RNF-GEN-5` O texto bruto do informe é preservado integralmente e sempre acessível.
- `RNF-GEN-6` Nenhuma mensagem ao usuário afirma aptidão operacional. Linguagem descritiva apenas.
- `RNF-GEN-7` Idioma padrão pt-BR; toda string de interface vem de arquivo de tradução — **inclusive o conteúdo do informe**, não só a casca. Os textos de destaque (`core/highlights/strings.ts`) e todo o texto do ViewModel (`viewmodel/strings.ts`) saem no idioma escolhido; `services.getReport` repassa `settings.language` para as duas camadas. Idioma desconhecido cai no padrão em vez de quebrar.

## Stack

TypeScript em monorepo com npm workspaces. **Electron** como casca de desktop: processo principal em Node (rede, disco, parsing) e renderer em React (só interface). Empacotamento com `electron-builder` para instalador NSIS e executável portátil. `core` permanece puro. Testes com Vitest; propriedades com fast-check; E2E com Playwright contra o app empacotado.

> Alternativa considerada e descartada para a v1: **Tauri** produz executável muito menor (~10 MB contra ~120 MB), mas exige toolchain Rust e dividiria a lógica entre Rust e TypeScript. Se o tamanho do binário virar prioridade, a troca afeta apenas SDD-10 e SDD-14 — o `core` não muda.

## Referência normativa

**ICA 105-16 "Códigos Meteorológicos"**, DECEA/COMAER, 2017 — seção 3.2 e Tabela 4678. Toda regra de parsing cita o item da norma. Ver [docs/01-estudo-metar.md](../01-estudo-metar.md).
