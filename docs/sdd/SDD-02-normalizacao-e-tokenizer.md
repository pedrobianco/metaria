# SDD-02 — Normalização e tokenizer

Arquivos: `core/src/normalize.ts`, `core/src/tokenizer.ts`.

## Normalização

```ts
export function normalizeRaw(input: string): { text: string; original: string };
```

- `RF-NRM-1` Preservar `original` byte a byte. `RNF-GEN-5`
- `RF-NRM-2` Remover cabeçalho de boletim WMO quando presente na primeira linha (padrão `^S[AP]\w{2}\s+\w{4}\s+\d{6}(\s+(CC|RR|AA)[A-Z])?$`).
- `RF-NRM-3` Remover o terminador `=` final e qualquer espaço em volta.
- `RF-NRM-4` Converter CR/LF e tabs em espaço único; colapsar espaços múltiplos; remover espaços das pontas.
- `RF-NRM-5` Converter para maiúsculas **apenas** o texto usado no casamento; `original` fica intacto.
- `RF-NRM-6` Remover caracteres de controle não imprimíveis.
- `RF-NRM-7` Entrada vazia ou só espaços produz `text = ''` — não lança.

## Tokenizer

```ts
export interface Token { value: string; index: number; start: number; end: number }
export function tokenize(text: string): Token[];
export class TokenCursor {
  readonly tokens: Token[];
  get index(): number;
  peek(offset?: number): Token | undefined;
  next(): Token | undefined;
  consume(n: number): Token[];
  hasMore(): boolean;
  rest(): Token[];
  seek(index: number): void;
}
```

- `RF-TOK-1` Separação por espaço simples após a normalização.
- `RF-TOK-2` `start`/`end` são deslocamentos no texto normalizado, para permitir realce na interface.
- `RF-TOK-3` O cursor **nunca** retrocede automaticamente; só `seek` explícito, usado por leitores com *lookahead* que desistem.
- `RF-TOK-4` `peek(n)` fora da faixa devolve `undefined`, nunca lança.

## Critérios de aceitação

- `CA-NRM-1` `normalizeRaw("SAXX SBKP 040200Z\r\nMETAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016=")` produz texto começando em `METAR` e terminando em `Q1016`.
- `CA-NRM-2` `normalizeRaw("")` e `normalizeRaw("   ")` devolvem `text === ''` sem lançar.
- `CA-TOK-1` `tokenize` de `"METAR  SBKP   040200Z"` devolve 3 tokens com índices 0, 1, 2.
- `CA-TOK-2` Para qualquer entrada, `tokens.map(t => text.slice(t.start, t.end))` é igual a `tokens.map(t => t.value)`.
