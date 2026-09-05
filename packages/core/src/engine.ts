/** SDD-03 — Motor de leitores de grupo. */

import type { GroupReader, ParseContext } from './reader.ts';
import type { TokenCursor } from './tokenizer.ts';

/**
 * Percorre os tokens aplicando os leitores em ordem canônica.
 *
 * O índice de leitores avança monotonicamente (RF-ENG-3): um grupo já
 * ultrapassado não volta a casar, e é isso que desambigua tokens de mesma
 * forma em posições diferentes.
 */
export function runReaders(
  readers: readonly GroupReader[],
  cursor: TokenCursor,
  ctx: ParseContext,
): void {
  let readerIdx = 0;
  const occurrences = new Map<string, number>();

  while (cursor.hasMore()) {
    let consumed = false;

    for (let i = readerIdx; i < readers.length; i += 1) {
      const reader = readers[i];
      if (reader === undefined) break;

      const seen = occurrences.get(reader.id) ?? 0;
      if (reader.maxOccurrences !== undefined && seen >= reader.maxOccurrences) continue;

      if (!reader.matches(cursor, ctx)) continue;

      const before = cursor.index;
      reader.read(cursor, ctx);
      // RF-ENG-6 — trava contra leitor que não consome nada
      if (cursor.index === before) cursor.next();

      const count = seen + 1;
      occurrences.set(reader.id, count);

      // RF-ENG-4 — repetível permanece no mesmo índice até esgotar o máximo
      const exhausted =
        !reader.repeatable ||
        (reader.maxOccurrences !== undefined && count >= reader.maxOccurrences);
      readerIdx = exhausted ? i + 1 : i;

      consumed = true;
      break;
    }

    if (!consumed) {
      // RF-ENG-5 — token órfão vai para diagnóstico e o parsing continua
      const token = cursor.next();
      if (token !== undefined) {
        ctx.diagnostics.unrecognized.push({ token: token.value, index: token.index });
      }
    }
  }
}
