/** SDD-08 (RF-APT-9) — trigramas e coeficiente de Dice, usados para similaridade e para o índice invertido de busca aproximada. */

export function trigramSet(s: string): Set<string> {
  const padded = `  ${s} `;
  const grams = new Set<string>();
  for (let i = 0; i < padded.length - 2; i += 1) {
    grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

export function diceFromSets(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const g of smaller) {
    if (larger.has(g)) shared += 1;
  }
  return (2 * shared) / (a.size + b.size);
}

export function trigramSimilarity(a: string, b: string): number {
  if (a === '' || b === '') return 0;
  return diceFromSets(trigramSet(a), trigramSet(b));
}
