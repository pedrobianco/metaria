# 06 — Arquitetura proposta

## 6.1 Crítica ao diagrama inicial

O diagrama do enunciado coloca `Airport Resolver` e `Aircraft Profile` como consumidores paralelos do METAR normalizado. Dois problemas:

1. O **AirportResolver precisa rodar antes** da consulta, não depois — é ele que transforma `"Viracopos"` em `SBKP` para que se saiba **o que** consultar.
2. O **AircraftProfile não é um consumidor de dados, é uma política de apresentação**. Se ele receber o METAR normalizado e produzir texto diretamente, a lógica de formatação se espalha e volta o `if (aircraft == "A320")`.

## 6.2 Arquitetura proposta

```
                    ┌───────────────────────────────────────┐
                    │  UI  (pt-BR / en)                     │
                    │  render puro de um ViewModel           │
                    └───────────────┬───────────────────────┘
                                    │ WeatherViewModel
                    ┌───────────────▼───────────────────────┐
   ┌───────────────►│  Presentation Layer                   │
   │                │  AircraftProfile → ViewModelBuilder   │
   │                └───────────────┬───────────────────────┘
   │                                │ EnrichedObservation
   │                ┌───────────────▼───────────────────────┐
   │                │  Enrichment / Derivation              │
   │  runway        │  teto · categoria · UR · alt-densidade │
   │  selection     │  componentes de vento · regras de      │
   │                │  destaque (rule engine)               │
   │                └───────────────┬───────────────────────┘
   │                                │ NormalizedObservation
   │                ┌───────────────▼───────────────────────┐
   │                │  METAR Parser  (núcleo puro)          │
   │                │  Tokenizer → GroupReaders → Model     │
   │                └───────────────┬───────────────────────┘
   │                                │ RawReport
   │                ┌───────────────▼───────────────────────┐
   │                │  Weather Gateway                      │
   │                │  Provider chain + cache + retry +      │
   │                │  circuit breaker + rate limit          │
   │                └───────┬───────────────┬───────────────┘
   │                        │               │
   │            ┌───────────▼──┐   ┌────────▼─────────┐
   │            │ AWC / NOAA   │   │ REDEMET (DECEA)  │  ... outros
   │            └──────────────┘   └──────────────────┘
   │
┌──┴──────────────────────────────────────────────────────┐
│  Airport Directory                                       │
│  AirportResolver (ICAO / IATA / nome / cidade)           │
│  RunwayRepository (rumos VERDADEIROS)                    │
└──────────────────────────────────────────────────────────┘
```

### Responsabilidades

| Camada | Responsabilidade | Não faz |
|---|---|---|
| **Airport Directory** | Resolver texto livre → aeroporto; fornecer pistas com rumo verdadeiro | Nada de meteorologia |
| **Weather Gateway** | Obter o **texto bruto** do METAR de uma cadeia de provedores, com cache e degradação | Não interpreta o METAR |
| **METAR Parser** | Texto bruto → `NormalizedObservation`. **Puro, sem I/O, sem dependências** | Não deriva nada, não formata, não conhece aeronave |
| **Enrichment** | Derivar tudo que é cálculo objetivo (teto, UR, componentes de vento, regras) | Não escolhe o que mostrar |
| **Presentation** | Aplicar o `AircraftProfile`: selecionar, ordenar, agrupar, formatar unidades, nomear | Não calcula meteorologia |
| **UI** | Renderizar o `ViewModel`. Zero regra de negócio | Não sabe o que é METAR |

**Invariante de projeto:** a UI nunca importa o `NormalizedObservation`. Se precisar, é sinal de que uma regra vazou para a camada errada.

---

## 6.3 O parser em detalhe

### 6.3.1 Pipeline

```
raw string
  → normalize()      remove cabeçalho WMO, '=' final, CRLF, espaços múltiplos
  → tokenize()       divide por espaço; isola a fronteira RMK
  → readGroups()     máquina de estados sobre GroupReaders ordenados
  → NormalizedObservation + ParseDiagnostics
```

### 6.3.2 `GroupReader`

```ts
interface GroupReader {
  id: string;
  section: 'header' | 'body' | 'supplementary' | 'trend' | 'remarks';
  repeatable: boolean;
  maxOccurrences?: number;
  /** decide se ESTE token pertence a ESTE grupo, no estado atual */
  matches(token: string, ctx: ParseContext): boolean;
  /** consome 1..n tokens (lookahead para casos como "1 1/2SM") */
  read(tokens: TokenCursor, ctx: ParseContext): void;
}
```

Os leitores são registrados em **ordem canônica** e o motor avança monotonicamente. Um token que nenhum leitor da posição atual aceita é testado contra os leitores seguintes (permitindo grupos omitidos); se ainda assim ninguém aceitar, vai para `diagnostics.unrecognized[]` com índice — **e o parsing continua**.

### 6.3.3 Regras de robustez

- **Nunca lançar exceção** em modo `LENIENT` (padrão). `STRICT` é opcional, para testes.
- **Sempre** preservar `raw`.
- Cada campo carrega `source: 'PARSED' | 'DERIVED' | 'CAVOK' | 'DEFAULT'`.
- Cada campo pode ser `UNKNOWN` (barras `///`) — distinto de **ausente**. São três estados: presente, ausente, explicitamente desconhecido.
- Validações da Tabela 4678 (combinações de `w'w'`) geram `diagnostics.warnings[]`, **não** falha.
- `remarks.raw` sempre guardado; parsers de RMK são plugins por região.

---

## 6.4 Componentes de vento (requisito nº 8)

### 6.4.1 Matemática

Com `θ` = ângulo entre o vento e o eixo da pista:

```
θ = normalizeTo180( windDirectionTrue − runwayHeadingTrue )

headwind  = V · cos(θ)     (> 0 = proa; < 0 = cauda)
crosswind = V · sin(θ)     (> 0 = pela direita; < 0 = pela esquerda)
```

`normalizeTo180` mapeia para o intervalo (−180, +180].

### 6.4.2 Dados necessários e a armadilha do referencial

| Dado | Origem | Referencial |
|---|---|---|
| Direção do vento | METAR, grupo `ddd` | **VERDADEIRO** (ICA 105-16, 3.2.5.1: *"direção média verdadeira"*) |
| Rumo da pista | Base de aeroportos | **precisa ser VERDADEIRO** |

**O designador da pista é magnético e arredondado à dezena.** Usá-lo como rumo introduz erro igual à declinação magnética mais o arredondamento.

**Exemplo verificado, SBKP:** pista **15/33**; rumos **verdadeiros 128° / 308°** (OurAirports `le_heading_degT`/`he_heading_degT`). O designador sugeriria 150°/330° → **22° de erro**. Com vento de 20 kt isso muda o componente cruzado em vários nós.

**Atenção adicional:** fontes diferentes usam referenciais diferentes. O endpoint `airport` da AWC devolve `alignment: 148` para a mesma pista — valor **magnético**. Ou seja: **o repositório de pistas precisa declarar o referencial de cada valor** (`headingRef: 'TRUE' | 'MAGNETIC'`) e converter, nunca assumir.

Se apenas o rumo magnético estiver disponível: `rumoVerdadeiro = rumoMagnético + declinação(E positiva)`, com a declinação obtida do WMM para a posição e a data.

### 6.4.3 Tratamento de casos especiais

| Caso | Tratamento |
|---|---|
| `VRB` | **Não calcular** um componente único. Apresentar o **pior caso** (`crosswind = V`, `headwind` indeterminado) rotulado como "vento variável — pior caso". |
| `00000KT` | Todos os componentes = 0. |
| Rajada `G` | Calcular **dois conjuntos**: com a média e com a rajada, e exibir ambos. A FSF (ALAR BN 8.6) registra que o valor demonstrado de vento cruzado "geralmente se aplica a vento estável" — logo a rajada merece linha própria. |
| Grupo `dndndnVdxdxdx` | Calcular o componente cruzado nos **dois extremos** e apresentar a faixa. |
| `P99KT` | Tratar como "≥ 100 kt", propagando o qualificador. |
| Sem dados de pista | Oferecer entrada manual de rumo. |

### 6.4.4 Limite deliberado de escopo

O software **calcula e apresenta componentes**. Ele **não** compara com limites de aeronave, porque (conforme documentos 02–04) os limites publicamente verificáveis são inconsistentes. Se limites forem adicionados no futuro, serão **dados configuráveis com proveniência declarada**, exibidos como referência para simulação — nunca como autorização operacional.

---

## 6.5 Motor de regras de destaque (requisito nº 7)

Regras declarativas, não `if` espalhados:

```ts
interface WeatherHighlightRule {
  id: string;                       // "low-ceiling"
  severity: 'INFO' | 'ATENCAO' | 'DESTAQUE';
  category: 'VENTO' | 'VISIBILIDADE' | 'TETO' | 'CONVECCAO' | 'PRECIPITACAO' | 'PISTA';
  applies(obs: EnrichedObservation, ctx: RuleContext): boolean;
  message: LocalizedTemplate;
  /** limiar de origem — auditável */
  basis: EvidenceRef[];
}
```

Conjunto inicial, com limiares ancorados no próprio código METAR (documento 01) e não em números arbitrários:

| Regra | Gatilho | Base |
|---|---|---|
| Visibilidade reduzida | vis < 5.000 m | limiar de `BR`/litometeoros (ICA 3.2.8.12/13) |
| Visibilidade muito baixa | vis < 1.000 m ou RVR presente | limiar de `FG` (3.2.8.14) / gatilho de RVR (3.2.7.1) |
| Teto baixo | base `BKN`/`OVC` mais baixa < 1.500 ft | comparável a mínimos de CAT I |
| Nuvem de significado operacional | base < 5.000 ft ou CB/TCU | definição da ICA 3.2.9.1.1.2 NOTA 1 |
| Trovoada | `TS` ou `VCTS` | 3.2.8.8 |
| Convecção | `CB` ou `TCU` | 3.2.9.1.3.1 |
| Precipitação forte | qualquer `+` em precipitação | 3.2.8.4 |
| Congelante | `FZ*` | 3.2.8.9 |
| Rajada | grupo `G` presente | 3.2.5.5 (≥ 10 kt acima da média) |
| Vento cruzado significativo | \|crosswind\| ≥ 15 kt (configurável) | derivado; limiar declarado como convenção do produto |
| Vento de cauda | headwind < 0 | derivado |
| Cortante | `WS` presente | 3.2.13.3 |
| Aproximação exigente | combinação de ≥ 2 regras de ATENÇÃO | composição |
| Informe antigo | idade > 1 h 15 min | METAR é horário |
| Informe automático | `AUTO` presente | 3.2.4 |

**Restrição de linguagem obrigatória:** as mensagens descrevem **condições meteorológicas**, nunca aptidão operacional. "Teto baixo", "vento cruzado de 18 kt na pista 15" — nunca "aproximação insegura" ou "não pouse". Um rodapé fixo declara que o software é para consulta e simulação e não substitui documentação operacional.

---

## 6.6 AirportResolver (requisito nº 9)

```
entrada livre  →  normalizar (minúsculas, remover acentos e pontuação)
               →  1. ICAO exato (4 letras)          confiança 1.00
               →  2. IATA exato (3 letras)          confiança 0.95
               →  3. igualdade de nome / cidade     confiança 0.90
               →  4. prefixo de nome / cidade       confiança 0.75
               →  5. similaridade (trigramas)       confiança 0.40–0.70
               →  ordenar por confiança, depois por porte e serviço regular
               →  ≥ 2 candidatos próximos ⇒ UI de desambiguação
```

Índice construído sobre `airports.csv` do OurAirports, usando os campos `ident`, `iata_code`, `name`, `municipality` e `keywords`.

Verificação real: `SBKP` tem `name = "Viracopos International Airport"` e `municipality = "Campinas"` — portanto `"Viracopos"` casa pela regra 3/4 no nome e `"Campinas"` casa pela regra 3 na cidade. Ambos resolvem para o mesmo aeroporto. Já `"Cumbica"` só resolve para `SBGR` porque aparece em `keywords` — o que confirma que o campo `keywords` **precisa** entrar no índice.

Um filtro por país/região é necessário para nomes ambíguos (existem muitos "Campinas" no mundo); a ordenação por `scheduled_service = yes` e `type = large_airport` resolve a maioria dos casos.

Saída:

```json
{ "icao": "SBKP", "iata": "VCP", "name": "Viracopos International Airport",
  "city": "Campinas", "country": "BR", "lat": -23.007404, "lon": -47.134502,
  "elevationFt": 2170, "confidence": 0.9, "matchedOn": "municipality" }
```
