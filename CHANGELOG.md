# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).
Versionamento conforme [SemVer](https://semver.org/lang/pt-BR/). Ver [SDD-15](docs/sdd/SDD-15-ci-e-releases.md).

Cada entrada registra a fase do [SDD-13](docs/sdd/SDD-13-repositorio-e-execucao.md) concluída e os requisitos entregues.

## [Não lançado]

### Adicionado

- **SDD-15** — spec de integração contínua e releases: portões de qualidade, versionamento, ritual de tag e publicação no GitHub (`RF-CI-1..7`, `RF-REL-1..18`).
- Workflow `ci.yml` com verificação de tipos, testes e limiares de cobertura.
- `CHANGELOG.md`.

## [0.1.0] — 2026-09-05

Fases **F0 a F3** concluídas. Parser METAR implementado; sem interface ainda.

### Adicionado

- Pesquisa técnica (`docs/01`–`12`): especificação do METAR pela ICA 105-16 (DECEA/COMAER, 2017), estudo dos Airbus A320/A350/A380, arquitetura, fontes de dados testadas ao vivo e roadmap.
- Specs `SDD-00` a `SDD-14`, fonte de verdade da implementação, com requisitos identificados e rastreabilidade obrigatória.
- `@metar/core`: parser METAR puro, sem dependências de runtime.
  - Modelo com três estados por campo — presente, ausente e desconhecido (`RF-MOD-1`, `RF-MOD-7`).
  - Normalização e tokenizer (`RF-NRM-1..7`, `RF-TOK-1..4`).
  - Motor de leitores com índice monotônico (`RF-ENG-1..11`).
  - Os 22 leitores de grupo (`RF-RDR-1..37`).
  - Validação da Tabela 4678 e coerência entre grupos (`RF-VAL-1..23`).
- 146 testes; cobertura de linhas 99,6 % e de ramos 89,5 %; nenhuma exceção em modo LENIENT.

### Decisões

- `DEC-1` Perfis de aeronave fora do escopo.
- `DEC-5` Aplicação de desktop com Electron, sem servidor HTTP.
- `DEC-7` v1 sem assinatura digital.
- `DEC-8` Sem auto-update; apenas aviso de versão nova.
