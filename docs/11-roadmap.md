# 11 — Roadmap de implementação

Cada etapa é entregável e testável por si. Nada de "big bang".

---

## Etapa 0 — Fundação (0,5 dia)
- Monorepo, linter, formatter, CI com testes + cobertura.
- Definição do stack (ver questão em aberto no documento 12).
- Pacote `core` puro, **sem dependências de runtime**.

**Pronto quando:** CI verde num teste trivial.

---

## Etapa 1 — Parser METAR (núcleo do projeto)
- Tokenizer + motor de `GroupReader` + os leitores de todos os grupos do documento 01.
- `NormalizedObservation` completo com os três estados por campo.
- Modo LENIENT/STRICT e `ParseDiagnostics`.
- Suíte com os 50 casos obrigatórios do documento 10 + *property-based* + fuzzing.
- Corpus real congelado (baixado do AWC, versionado).

**Pronto quando:** 0 exceções em 50k METARs reais; cobertura ≥ 95 %.
**Esta é a etapa que não pode ser apressada** — todo o resto depende dela.

---

## Etapa 2 — Diretório de aeroportos + resolver
- Ingestão de `airports.csv` e `runways.csv` do OurAirports para um índice local.
- `AirportResolver` com as 5 estratégias de casamento e pontuação de confiança.
- `RunwayRepository` com `headingRef` explícito.

**Pronto quando:** "SBKP", "Viracopos" e "Campinas" resolvem para SBKP; SBKP devolve 15/33 com rumos verdadeiros 128/308.

---

## Etapa 3 — Gateway meteorológico
- Provedores AWC, TGFTP e REDEMET atrás de uma interface comum.
- Cache em duas camadas, *token bucket*, *circuit breaker*, resposta *stale* com idade.
- Endpoint HTTP próprio (resolve o problema de CORS).

**Pronto quando:** derrubando o provedor primário artificialmente, a aplicação continua respondendo com dado marcado como antigo.

---

## Etapa 4 — Enrichment
- Teto, categoria de voo, UR, spread, conversões de pressão, altitude-pressão e densidade.
- **Componentes de vento** por pista, com todos os casos especiais do documento 06.4.3.
- Motor de regras de destaque com o conjunto inicial da tabela 06.5.

**Pronto quando:** os componentes de vento batem com cálculos manuais em 20 casos, incluindo VRB, rajada e faixa de variação.

---

## Etapa 5 — Perfis de aeronave
- `AircraftWeatherProfile` como dado declarativo com herança.
- Perfis: genérico, `airbus.common`, `a320-family`, `airbus.widebody-modern`, `a350`, `a380`.
- `ProfileDifference` com `EvidenceRef` para cada divergência do documento 05.
- **Teste de diferença** (documento 10.4) no CI.

**Pronto quando:** o teste de diferença passa e uma divergência inventada de propósito quebra o build.

---

## Etapa 6 — Interface
- Busca com desambiguação; painel do aeroporto; seletores de aeronave e pista.
- Blocos renderizados a partir do `ViewModel`; faixa de destaques; decodificação grupo a grupo; METAR bruto.
- i18n pt-BR / en-US; acessibilidade; estados de erro distintos.
- Estado na URL.

**Pronto quando:** E2E cobre o fluxo completo e a troca de aeronave altera apenas os blocos previstos.

---

## Etapa 7 — Refino e extensão
- TAF (o parser reaproveita boa parte dos leitores: FM 51 compartilha grupos com o FM 15).
- Histórico e tendência entre informes sucessivos (o AWC já entrega até 30 dias).
- Novos perfis: A330, B737, B787, E190 — **cada um é um arquivo de dados**, sem tocar no núcleo.
- Validação cruzada semanal contra AVWX/CheckWX.

---

## Fora de escopo (decisão explícita)

- Cálculo de desempenho de decolagem/pouso.
- Comparação com limites de aeronave como julgamento de aptidão.
- Qualquer afirmação sobre segurança de operação.
- Reprodução de telas reais de cockpit Airbus (marca registrada e sem base documental pública suficiente).
