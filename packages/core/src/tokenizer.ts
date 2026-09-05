/** SDD-02 — Tokenizer e cursor. */

export interface Token {
  value: string;
  /** Posição do token na lista. */
  index: number;
  /** Deslocamentos no texto normalizado, para realce na interface. RF-TOK-2 */
  start: number;
  end: number;
}

/** RF-TOK-1 — separação por espaço simples, após a normalização. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  if (text.length === 0) return tokens;

  let cursor = 0;
  let index = 0;
  while (cursor < text.length) {
    while (cursor < text.length && text[cursor] === ' ') cursor += 1;
    if (cursor >= text.length) break;
    const start = cursor;
    while (cursor < text.length && text[cursor] !== ' ') cursor += 1;
    tokens.push({ value: text.slice(start, cursor), index, start, end: cursor });
    index += 1;
  }
  return tokens;
}

/**
 * Cursor de leitura. Nunca retrocede sozinho: só `seek` explícito,
 * usado por leitores com lookahead que desistem (RF-TOK-3).
 */
export class TokenCursor {
  readonly tokens: readonly Token[];
  #index = 0;

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens;
  }

  get index(): number {
    return this.#index;
  }

  /** RF-TOK-4 — fora da faixa devolve `undefined`, nunca lança. */
  peek(offset = 0): Token | undefined {
    return this.tokens[this.#index + offset];
  }

  /** Valor do token à frente, ou string vazia. Conveniência para regex. */
  peekValue(offset = 0): string {
    return this.tokens[this.#index + offset]?.value ?? '';
  }

  next(): Token | undefined {
    const token = this.tokens[this.#index];
    if (token !== undefined) this.#index += 1;
    return token;
  }

  consume(n: number): Token[] {
    const out: Token[] = [];
    for (let i = 0; i < n; i += 1) {
      const token = this.next();
      if (token === undefined) break;
      out.push(token);
    }
    return out;
  }

  hasMore(): boolean {
    return this.#index < this.tokens.length;
  }

  rest(): Token[] {
    return this.tokens.slice(this.#index);
  }

  seek(index: number): void {
    this.#index = Math.max(0, Math.min(index, this.tokens.length));
  }
}
