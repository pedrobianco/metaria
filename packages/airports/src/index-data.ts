/** Carrega e prepara `data/airports.index.json` (RF-APT-1). Único ponto de I/O do pacote. */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeQuery } from './normalize.ts';
import { trigramSet } from './trigram.ts';
import type { Runway } from './types.ts';

const MIN_FUZZY_WORD_LEN = 3;

export interface AirportRecord {
  icao: string;
  iata?: string;
  name: string;
  city?: string;
  country: string;
  keywords?: string;
  lat: number;
  lon: number;
  elevationFt?: number;
  type: 'large_airport' | 'medium_airport' | 'small_airport';
  scheduledService: boolean;
  runways: Runway[];
  /** Pré-computados no carregamento — RNF-APT-2 (p95 < 5 ms) não pode renormalizar a cada busca. */
  normName: string;
  normCity?: string;
  normKeywords: string[];
  /** Palavras (nome + município) usadas como unidade de comparação no RF-APT-9 — evita que um
   * nome longo ("Viracopos International Airport") dilua o score contra uma consulta curta. */
  fuzzyWords: string[];
}

interface RawAirportRecord {
  icao: string;
  iata?: string;
  name: string;
  city?: string;
  country: string;
  keywords?: string;
  lat: number;
  lon: number;
  elevationFt?: number;
  type: 'large_airport' | 'medium_airport' | 'small_airport';
  scheduledService: boolean;
  runways: Runway[];
}

export interface AirportIndex {
  generatedAt: string;
  source: { airports: string; runways: string };
  airports: AirportRecord[];
  byIcao: ReadonlyMap<string, AirportRecord>;
  /** RF-APT-6 — IATA exato é O(1) em vez de varrer ~30 mil registros. */
  byIata: ReadonlyMap<string, AirportRecord>;
  /** Índice invertido trigrama → ICAOs que têm esse trigrama em algum `fuzzyWords`. */
  trigramIndex: ReadonlyMap<string, ReadonlySet<string>>;
  /** Trigramas por palavra única, computados uma vez — muitos aeroportos repetem palavras
   * como "international" ou "airport"; recalcular por ocorrência seria refazer o mesmo trabalho. */
  wordTrigramSets: ReadonlyMap<string, ReadonlySet<string>>;
  /** RF-APT-7 — igualdade de nome/município é O(1) em vez de varrer ~30 mil registros. */
  byNormName: ReadonlyMap<string, readonly AirportRecord[]>;
  byNormCity: ReadonlyMap<string, readonly AirportRecord[]>;
  /** RF-APT-8 — baldes pelos 3 primeiros caracteres, para o prefixo só varrer o balde, não tudo. */
  namePrefixBuckets: ReadonlyMap<string, readonly AirportRecord[]>;
  cityPrefixBuckets: ReadonlyMap<string, readonly AirportRecord[]>;
  keywordPrefixBuckets: ReadonlyMap<string, readonly AirportRecord[]>;
}

const PREFIX_BUCKET_LEN = 3;

function addToBucket<T>(map: Map<string, T[]>, key: string, value: T): void {
  const bucket = map.get(key);
  if (bucket === undefined) map.set(key, [value]);
  else bucket.push(value);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Em dev, este arquivo vive em packages/airports/src — três níveis acima é a raiz do repo.
 * Empacotado, vive em node_modules/@metar/airports/src, e o índice não está nem perto dali: vai
 * como extraResource (electron-builder.yml), fora do .asar. `process.resourcesPath` sempre existe
 * dentro do Electron (dev ou empacotado) mas em dev aponta pros recursos do PRÓPRIO Electron, não
 * do app — por isso quem sabe a diferença (`app.isPackaged`) é o `desktop`, não este pacote puro;
 * ele empurra o caminho certo por `setIndexPath` antes da primeira busca.
 */
let indexPathOverride: string | undefined;

export function setIndexPath(absolutePath: string): void {
  indexPathOverride = absolutePath;
  cached = undefined;
}

function resolveIndexPath(): string {
  return indexPathOverride ?? path.resolve(__dirname, '../../../data/airports.index.json');
}

let cached: AirportIndex | undefined;

export function loadIndex(): AirportIndex {
  if (cached === undefined) {
    const raw = JSON.parse(readFileSync(resolveIndexPath(), 'utf8')) as {
      generatedAt: string;
      source: { airports: string; runways: string };
      airports: RawAirportRecord[];
    };

    const byIcao = new Map<string, AirportRecord>();
    const trigramIndex = new Map<string, Set<string>>();
    const wordTrigramSets = new Map<string, Set<string>>();

    const airports = raw.airports.map((a): AirportRecord => {
      const normName = normalizeQuery(a.name);
      const normCity = a.city !== undefined ? normalizeQuery(a.city) : undefined;
      const words = new Set<string>();
      for (const w of normName.split(' ')) if (w.length >= MIN_FUZZY_WORD_LEN) words.add(w);
      if (normCity !== undefined) for (const w of normCity.split(' ')) if (w.length >= MIN_FUZZY_WORD_LEN) words.add(w);

      const record: AirportRecord = {
        ...a,
        normName,
        ...(normCity !== undefined ? { normCity } : {}),
        normKeywords: a.keywords !== undefined ? a.keywords.split(',').map((k) => normalizeQuery(k.trim())) : [],
        fuzzyWords: [...words],
      };

      for (const w of words) {
        let wordTrigrams = wordTrigramSets.get(w);
        if (wordTrigrams === undefined) {
          wordTrigrams = trigramSet(w);
          wordTrigramSets.set(w, wordTrigrams);
        }
        for (const g of wordTrigrams) {
          const bucket = trigramIndex.get(g) ?? new Set<string>();
          bucket.add(a.icao);
          trigramIndex.set(g, bucket);
        }
      }

      return record;
    });

    const byNormName = new Map<string, AirportRecord[]>();
    const byNormCity = new Map<string, AirportRecord[]>();
    const namePrefixBuckets = new Map<string, AirportRecord[]>();
    const cityPrefixBuckets = new Map<string, AirportRecord[]>();
    const keywordPrefixBuckets = new Map<string, AirportRecord[]>();

    const byIata = new Map<string, AirportRecord>();
    for (const a of airports) {
      byIcao.set(a.icao, a);
      if (a.iata !== undefined) byIata.set(a.iata, a);
      addToBucket(byNormName, a.normName, a);
      addToBucket(namePrefixBuckets, a.normName.slice(0, PREFIX_BUCKET_LEN), a);
      if (a.normCity !== undefined) {
        addToBucket(byNormCity, a.normCity, a);
        addToBucket(cityPrefixBuckets, a.normCity.slice(0, PREFIX_BUCKET_LEN), a);
      }
      for (const k of a.normKeywords) {
        addToBucket(keywordPrefixBuckets, k.slice(0, PREFIX_BUCKET_LEN), a);
      }
    }

    cached = {
      generatedAt: raw.generatedAt,
      source: raw.source,
      airports,
      byIcao,
      byIata,
      trigramIndex,
      wordTrigramSets,
      byNormName,
      byNormCity,
      namePrefixBuckets,
      cityPrefixBuckets,
      keywordPrefixBuckets,
    };
  }
  return cached;
}
