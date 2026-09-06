/** SDD-08 (RF-APT-5..13) — resolver de aeroportos. */

import { loadIndex, type AirportRecord } from './index-data.ts';
import { normalizeQuery } from './normalize.ts';
import { compareAirportPriority } from './tiebreak.ts';
import { diceFromSets, trigramSet } from './trigram.ts';
import type { ResolvedAirport, ResolveOptions } from './types.ts';

const FUZZY_MIN_SCORE = 0.3;

function toResolved(a: AirportRecord, confidence: number, matchedOn: ResolvedAirport['matchedOn']): ResolvedAirport {
  return {
    icao: a.icao,
    ...(a.iata !== undefined ? { iata: a.iata } : {}),
    name: a.name,
    ...(a.city !== undefined ? { city: a.city } : {}),
    country: a.country,
    lat: a.lat,
    lon: a.lon,
    ...(a.elevationFt !== undefined ? { elevationFt: a.elevationFt } : {}),
    confidence,
    matchedOn,
  };
}

export function resolveAirport(query: string, opts: ResolveOptions = {}): ResolvedAirport[] {
  const q = normalizeQuery(query);
  if (q === '') return []; // CA-APT-6

  const limit = opts.limit ?? 10;
  const index = loadIndex();
  const matchesCountry = (a: AirportRecord): boolean => opts.country === undefined || a.country === opts.country;

  // RF-APT-5 — ICAO exato
  if (/^[a-z0-9]{4}$/.test(q)) {
    const hit = index.byIcao.get(q.toUpperCase());
    if (hit !== undefined && matchesCountry(hit)) return [toResolved(hit, 1.0, 'icao')];
  }

  // RF-APT-6 — IATA exato
  if (/^[a-z]{3}$/.test(q)) {
    const hit = index.byIata.get(q.toUpperCase());
    if (hit !== undefined && matchesCountry(hit)) return [toResolved(hit, 0.95, 'iata')];
  }

  // RF-APT-7 — igualdade de nome ou município (normalizado) — O(1) via mapa, não varre tudo
  const equalityMatches = [...(index.byNormName.get(q) ?? []), ...(index.byNormCity.get(q) ?? [])]
    .filter(matchesCountry)
    .sort(compareAirportPriority);
  if (equalityMatches.length > 0) {
    return equalityMatches.slice(0, limit).map((a) => toResolved(a, 0.9, a.normName === q ? 'name' : 'municipality'));
  }

  // RF-APT-8 / RF-APT-11 — prefixo de nome, município ou keywords, restrito ao balde dos
  // 3 primeiros caracteres da consulta (RNF-APT-2 — varrer os ~30 mil registros por letra
  // digitada não cabe em 5 ms; o balde tem só uma fração disso).
  const prefixKey = q.slice(0, 3);
  const prefixCandidates = new Map<string, AirportRecord>();
  for (const a of index.namePrefixBuckets.get(prefixKey) ?? []) prefixCandidates.set(a.icao, a);
  for (const a of index.cityPrefixBuckets.get(prefixKey) ?? []) prefixCandidates.set(a.icao, a);
  for (const a of index.keywordPrefixBuckets.get(prefixKey) ?? []) prefixCandidates.set(a.icao, a);

  const prefixMatches = [...prefixCandidates.values()]
    .filter(
      (a) =>
        matchesCountry(a) &&
        (a.normName.startsWith(q) || a.normCity?.startsWith(q) === true || a.normKeywords.some((k) => k.startsWith(q))),
    )
    .sort(compareAirportPriority);
  if (prefixMatches.length > 0) {
    return prefixMatches.slice(0, limit).map((a) => {
      const matchedOn: ResolvedAirport['matchedOn'] = a.normName.startsWith(q)
        ? 'name'
        : a.normCity?.startsWith(q) === true
          ? 'municipality'
          : 'keywords';
      return toResolved(a, 0.75, matchedOn);
    });
  }

  // RF-APT-9 — similaridade por trigramas, via índice invertido (RNF-APT-2: não escaneia os
  // ~30 mil registros a cada busca — só os que compartilham ao menos um trigrama com a consulta).
  const qSet = trigramSet(q);
  // Usa só os trigramas mais RAROS da consulta para achar candidatos — um trigrama comum como
  // "air" tem um balde do tamanho de milhares de aeroportos e não ajuda a estreitar nada; os
  // mais raros, por definição, têm baldes pequenos. Sem isso, RNF-APT-2 (p95 < 5 ms) não sobrevive
  // a uma consulta cujos trigramas caem em baldes grandes do índice de ~30 mil aeroportos.
  const RAREST_TRIGRAMS_TO_USE = 4;
  const buckets = [...qSet]
    .map((g) => index.trigramIndex.get(g))
    .filter((b): b is ReadonlySet<string> => b !== undefined)
    .sort((a, b) => a.size - b.size)
    .slice(0, RAREST_TRIGRAMS_TO_USE);

  const candidateIcaos = new Set<string>();
  for (const bucket of buckets) {
    for (const icao of bucket) candidateIcaos.add(icao);
  }

  const scored: { a: AirportRecord; score: number }[] = [];
  for (const icao of candidateIcaos) {
    const a = index.byIcao.get(icao);
    if (a === undefined || !matchesCountry(a)) continue;
    let best = 0;
    for (const word of a.fuzzyWords) {
      const wordSet = index.wordTrigramSets.get(word);
      if (wordSet === undefined) continue;
      const score = diceFromSets(qSet, wordSet);
      if (score > best) best = score;
    }
    if (best > FUZZY_MIN_SCORE) scored.push({ a, score: best });
  }
  scored.sort((x, y) => y.score - x.score || compareAirportPriority(x.a, y.a));

  return scored.slice(0, limit).map(({ a, score }) => toResolved(a, 0.4 + 0.3 * Math.min(score, 1), 'fuzzy'));
}

/** RF-APT-13 — os dois primeiros candidatos a menos de 0,15 de confiança pedem desambiguação. */
export function isAmbiguous(results: readonly ResolvedAirport[]): boolean {
  const first = results[0];
  const second = results[1];
  if (first === undefined || second === undefined) return false;
  return first.confidence - second.confidence < 0.15;
}
