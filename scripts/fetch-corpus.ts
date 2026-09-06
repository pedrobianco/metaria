/**
 * SDD-12 (RF-TST-1) — baixa uma amostra real de METAR/SPECI da AWC e
 * congela em fixtures/corpus/<data>.txt, com metadados da coleta ao lado.
 *
 * A API `https://aviationweather.gov/api/data/metar?format=raw` limita cada
 * resposta a ~400 linhas, qualquer que seja a combinação de `ids` e `hours`
 * — verificado empiricamente em 06/09/2026 (ver HANDOFF.md §6, item 8).
 * Por isso o script consulta muitos lotes pequenos de estações em vez de
 * uma única consulta ampla, o que também evita truncamento silencioso.
 *
 * A lista de estações vem do CSV público do OurAirports (mesma fonte da
 * SDD-08), filtrada por `large_airport`/`medium_airport` e limitada por
 * prefixo de região OACI para garantir cobertura de "todas as regiões
 * OACI" sem depender de uma lista fixa digitada à mão.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AWC_URL = 'https://aviationweather.gov/api/data/metar';
const AIRPORTS_CSV_URL = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const USER_AGENT = 'metaria-fetch-corpus/0.1 (contato via github.com/pedrobianco/metaria)';

const BATCH_SIZE = 20;
const HOURS_BACK = 12;
const REQUEST_DELAY_MS = 900;
const STATIONS_PER_TYPE_PER_PREFIX = 20;
const TRUNCATION_WARNING_THRESHOLD = 395;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CORPUS_DIR = path.join(REPO_ROOT, 'fixtures', 'corpus');

interface AirportRow {
  icao: string;
  type: string;
}

/** Parser CSV mínimo, mas correto para campos entre aspas com vírgulas (RFC 4180). */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i);
    if (inQuotes) {
      if (ch === '"') {
        if (line.charAt(i + 1) === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

async function loadStationUniverse(): Promise<AirportRow[]> {
  const res = await fetch(AIRPORTS_CSV_URL, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`airports.csv: HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const header = parseCsvLine(lines[0] ?? '');
  const typeIdx = header.indexOf('type');
  const icaoIdx = header.indexOf('icao_code');
  const identIdx = header.indexOf('ident');

  const rows: AirportRow[] = [];
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    const type = cols[typeIdx] ?? '';
    if (type !== 'large_airport' && type !== 'medium_airport') continue;
    const icaoRaw = (cols[icaoIdx] || cols[identIdx] || '').toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(icaoRaw)) continue;
    rows.push({ icao: icaoRaw, type });
  }
  return rows;
}

/** Amostra por prefixo de região OACI (primeira letra do ICAO), large antes de medium. */
function selectStations(rows: AirportRow[]): string[] {
  const byPrefix = new Map<string, { large: string[]; medium: string[] }>();
  for (const { icao, type } of rows) {
    const prefix = icao.charAt(0);
    const bucket = byPrefix.get(prefix) ?? { large: [], medium: [] };
    if (type === 'large_airport') bucket.large.push(icao);
    else bucket.medium.push(icao);
    byPrefix.set(prefix, bucket);
  }

  const selected: string[] = [];
  for (const { large, medium } of byPrefix.values()) {
    selected.push(...large.slice(0, STATIONS_PER_TYPE_PER_PREFIX));
    selected.push(...medium.slice(0, STATIONS_PER_TYPE_PER_PREFIX));
  }
  return [...new Set(selected)];
}

function chunk<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchBatch(icaos: readonly string[]): Promise<{ lines: string[]; truncated: boolean }> {
  const url = `${AWC_URL}?ids=${icaos.join(',')}&format=raw&hours=${HOURS_BACK}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: controller.signal });
    if (!res.ok) {
      console.error(`  lote falhou (HTTP ${res.status}): ${icaos.join(',')}`);
      return { lines: [], truncated: false };
    }
    const text = await res.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const truncated = lines.length >= TRUNCATION_WARNING_THRESHOLD;
    if (truncated) {
      console.warn(`  aviso: lote pode ter sido truncado pelo teto da API (${lines.length} linhas)`);
    }
    return { lines, truncated };
  } catch (err) {
    console.error(`  lote falhou (${(err as Error).message}): ${icaos.join(',')}`);
    return { lines: [], truncated: false };
  } finally {
    clearTimeout(timeout);
  }
}

async function main(): Promise<void> {
  console.log('Baixando universo de estações (OurAirports, domínio público)...');
  const rows = await loadStationUniverse();
  const stations = selectStations(rows);
  console.log(
    `  ${rows.length} aeroportos large/medium no CSV; ${stations.length} selecionadas, distribuídas por região OACI.`,
  );

  const batches = chunk(stations, BATCH_SIZE);
  const collected = new Set<string>();
  let truncatedBatches = 0;

  console.log(`Consultando a AWC em ${batches.length} lotes de até ${BATCH_SIZE} estações (hours=${HOURS_BACK})...`);
  for (let i = 0; i < batches.length; i += 1) {
    const batch = batches[i];
    if (batch === undefined) continue;
    const { lines, truncated } = await fetchBatch(batch);
    for (const line of lines) collected.add(line);
    if (truncated) truncatedBatches += 1;
    process.stdout.write(`\r  lote ${i + 1}/${batches.length} — ${collected.size} informes únicos até agora`);
    if (i < batches.length - 1) await sleep(REQUEST_DELAY_MS);
  }
  console.log('');

  const date = new Date().toISOString().slice(0, 10);
  await mkdir(CORPUS_DIR, { recursive: true });

  const sorted = [...collected].sort();
  const outPath = path.join(CORPUS_DIR, `${date}.txt`);
  await writeFile(outPath, `${sorted.join('\n')}\n`, 'utf8');

  const meta = {
    collectedAt: new Date().toISOString(),
    source: `${AWC_URL} (format=raw)`,
    stationUniverseSource: AIRPORTS_CSV_URL,
    stationsQueried: stations.length,
    batches: batches.length,
    hoursBack: HOURS_BACK,
    reportCount: sorted.length,
    truncatedBatches,
    notes:
      'A API AWC limita cada resposta a ~400 linhas independente de ids/hours ' +
      '(achado de 06/09/2026, HANDOFF.md §6 item 8). O corpus é a união de muitos ' +
      'lotes pequenos, exatamente para evitar esse truncamento.',
  };
  await writeFile(path.join(CORPUS_DIR, `${date}.meta.json`), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  console.log(`Gravado fixtures/corpus/${date}.txt — ${sorted.length} informes reais únicos.`);
  if (truncatedBatches > 0) {
    console.warn(`Atenção: ${truncatedBatches} lote(s) de ${batches.length} podem ter sido truncados pelo teto da API.`);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
