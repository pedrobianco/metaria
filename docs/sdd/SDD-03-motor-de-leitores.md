# SDD-03 — Motor de leitores de grupo

Arquivos: `core/src/reader.ts`, `core/src/engine.ts`.

## Motivação normativa

ICA 105-16, 3.2 NOTA 4: *"Quando um elemento ou fenômeno não ocorre, o grupo correspondente, ou a extensão de um grupo, é omitido do informe."* → parsing posicional é inviável.

## Contrato

```ts
export interface ParseContext {
  mode: ParseMode;
  now: Date;                       // injetado — RNF-GEN-1
  obs: MutableObservation;
  diagnostics: Diagnostics;
  section: 'HEADER' | 'BODY' | 'SUPPLEMENTARY' | 'TREND' | 'REMARKS';
}

export interface GroupReader {
  id: string;
  repeatable: boolean;
  maxOccurrences?: number;
  matches(cursor: TokenCursor, ctx: ParseContext): boolean;
  read(cursor: TokenCursor, ctx: ParseContext): void;
}
```

- `RF-ENG-1` `matches` pode inspecionar mais de um token (`peek(1)`) — necessário para `1 1/2SM` e `WS ALL RWY`.
- `RF-ENG-2` `read` consome ao menos um token sempre que `matches` retornou `true`.

## Algoritmo

```
readerIdx = 0
enquanto cursor.hasMore():
    consumido = falso
    para i de readerIdx até fim:
        r = readers[i]
        se r.matches(cursor, ctx):
            posAntes = cursor.index
            r.read(cursor, ctx)
            se cursor.index == posAntes: cursor.next()      // trava de segurança
            readerIdx = r.repeatable && !atingiuMax(r) ? i : i + 1
            consumido = verdadeiro
            break
    se não consumido:
        diagnostics.unrecognized.push({ token, index })
        cursor.next()
```

- `RF-ENG-3` O índice de leitores **avança monotonicamente**: um grupo já ultrapassado não volta a casar. É isso que resolve a ambiguidade entre `9999` (visibilidade) e um valor de 4 dígitos em outra posição.
- `RF-ENG-4` Leitor repetível permanece no mesmo índice até atingir `maxOccurrences`; ao atingir, o índice avança.
- `RF-ENG-5` Token que nenhum leitor restante aceita vai para `diagnostics.unrecognized` e o cursor avança **um** token. O parsing continua.
- `RF-ENG-6` A trava de segurança impede laço infinito caso um leitor mal implementado não consuma nada.
- `RNF-ENG-1` Complexidade O(n·m) com n tokens e m leitores, ambos pequenos; alvo de desempenho em `CA-TST-5`.

## Modos

- `RF-ENG-7` `LENIENT` (padrão): nunca lança; acumula tudo em `diagnostics`.
- `RF-ENG-8` `STRICT`: lança `MetarParseError` na primeira entrada de `unrecognized` ou `warnings`. Usado só em testes e em ferramentas de validação.
- `RF-ENG-9` `diagnostics.strictModeWouldFail` é `true` sempre que `STRICT` teria lançado — permite medir qualidade sem quebrar o fluxo.

## Ordem canônica dos leitores

| # | Leitor | Repetível | Máx |
|---|---|---|---|
| 1 | `reportType` | não | — |
| 2 | `modifier` (COR, AMD, RTD) | sim | 3 |
| 3 | `station` | não | — |
| 4 | `dateTime` | não | — |
| 5 | `nil` | não | — |
| 6 | `auto` | não | — |
| 7 | `wind` | não | — |
| 8 | `windVariation` | não | — |
| 9 | `cavok` | não | — |
| 10 | `visibility` | não | — |
| 11 | `minimumVisibility` | não | — |
| 12 | `rvr` | sim | 4 |
| 13 | `weather` | sim | 3 |
| 14 | `cloud` | sim | 6 |
| 15 | `temperatureDewPoint` | não | — |
| 16 | `pressure` | sim | 2 |
| 17 | `recentWeather` | sim | 3 |
| 18 | `windShear` | sim | 4 |
| 19 | `sea` | não | — |
| 20 | `runwayState` | sim | 4 |
| 21 | `trend` | sim | 2 |
| 22 | `remarks` | não | — |

- `RF-ENG-10` `remarks` consome **todos** os tokens restantes.
- `RF-ENG-11` `trend` consome tokens até encontrar `RMK`, outro indicador de tendência, ou o fim.

## Critérios de aceitação

- `CA-ENG-1` Inserir `ZZZZ99` no meio de qualquer METAR válido: o resultado é idêntico ao original exceto por uma entrada em `unrecognized`.
- `CA-ENG-2` Para qualquer entrada, `tokens consumidos + unrecognized.length === tokens.length`. Nenhum token some.
- `CA-ENG-3` 10.000 entradas aleatórias de lixo: nenhuma exceção, nenhum laço infinito (timeout de 100 ms por entrada).
