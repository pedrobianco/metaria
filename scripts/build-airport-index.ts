/**
 * SDD-08 (RF-APT-1) — baixa airports.csv e runways.csv do OurAirports e
 * gera o índice compacto `data/airports.index.json`, sem dependência de
 * rede em tempo de execução (o resolver só lê este arquivo).
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AIRPORTS_CSV_URL = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const RUNWAYS_CSV_URL = 'https://davidmegginson.github.io/ourairports-data/runways.csv';
const USER_AGENT = 'metaria-build-airport-index/0.1 (contato via github.com/pedrobianco/metaria)';
const INCLUDED_TYPES = new Set(['large_airport', 'medium_airport', 'small_airport']);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(REPO_ROOT, 'data', 'airports.index.json');

interface Runway {
  ident: string;
  heading: number;
  headingRef: 'TRUE';
  lengthFt?: number;
  widthFt?: number;
  surface?: string;
  closed: boolean;
}

interface AirportIndexEntry {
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

/** Parser CSV mínimo, correto para campos entre aspas com vírgulas (RFC 4180). */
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

async function fetchCsv(url: string): Promise<{ header: string[]; rows: string[][] }> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const header = parseCsvLine(lines[0] ?? '');
  const rows = lines.slice(1).map(parseCsvLine);
  return { header, rows };
}

function col(header: readonly string[], row: readonly string[], name: string): string {
  return row[header.indexOf(name)] ?? '';
}

async function main(): Promise<void> {
  console.log('Baixando airports.csv e runways.csv (OurAirports, domínio público)...');
  const [airports, runways] = await Promise.all([fetchCsv(AIRPORTS_CSV_URL), fetchCsv(RUNWAYS_CSV_URL)]);

  const byIcao = new Map<string, AirportIndexEntry>();

  for (const row of airports.rows) {
    const type = col(airports.header, row, 'type');
    if (!INCLUDED_TYPES.has(type)) continue; // RF-APT-2

    const icaoRaw = (col(airports.header, row, 'icao_code') || col(airports.header, row, 'ident')).toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(icaoRaw)) continue; // RF-APT-2

    const lat = Number(col(airports.header, row, 'latitude_deg'));
    const lon = Number(col(airports.header, row, 'longitude_deg'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const elevationRaw = col(airports.header, row, 'elevation_ft');
    const iata = col(airports.header, row, 'iata_code');
    const municipality = col(airports.header, row, 'municipality');
    const keywords = col(airports.header, row, 'keywords');

    byIcao.set(icaoRaw, {
      icao: icaoRaw,
      ...(iata !== '' ? { iata } : {}),
      name: col(airports.header, row, 'name'),
      ...(municipality !== '' ? { city: municipality } : {}),
      country: col(airports.header, row, 'iso_country'),
      ...(keywords !== '' ? { keywords } : {}),
      lat,
      lon,
      ...(elevationRaw !== '' && Number.isFinite(Number(elevationRaw))
        ? { elevationFt: Number(elevationRaw) }
        : {}),
      type: type as AirportIndexEntry['type'],
      scheduledService: col(airports.header, row, 'scheduled_service') === 'yes',
      runways: [],
    });
  }

  let runwayCount = 0;
  for (const row of runways.rows) {
    const icao = col(runways.header, row, 'airport_ident').toUpperCase();
    const airport = byIcao.get(icao);
    if (airport === undefined) continue;

    const closed = col(runways.header, row, 'closed') === '1'; // RF-APT-4
    const lengthRaw = col(runways.header, row, 'length_ft');
    const widthRaw = col(runways.header, row, 'width_ft');
    const surface = col(runways.header, row, 'surface');

    for (const end of ['le', 'he'] as const) {
      const ident = col(runways.header, row, `${end}_ident`);
      const headingRaw = col(runways.header, row, `${end}_heading_degT`);
      if (ident === '' || headingRaw === '' || !Number.isFinite(Number(headingRaw))) continue;

      airport.runways.push({
        ident,
        heading: Number(headingRaw), // RF-APT-3 — sempre le/he_heading_degT, sempre TRUE
        headingRef: 'TRUE',
        ...(lengthRaw !== '' && Number.isFinite(Number(lengthRaw)) ? { lengthFt: Number(lengthRaw) } : {}),
        ...(widthRaw !== '' && Number.isFinite(Number(widthRaw)) ? { widthFt: Number(widthRaw) } : {}),
        ...(surface !== '' ? { surface } : {}),
        closed,
      });
      runwayCount += 1;
    }
  }

  const index = {
    generatedAt: new Date().toISOString(), // RNF-APT-1
    source: { airports: AIRPORTS_CSV_URL, runways: RUNWAYS_CSV_URL },
    airports: [...byIcao.values()],
  };

  await mkdir(path.dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, `${JSON.stringify(index)}\n`, 'utf8');
  console.log(`Gravado data/airports.index.json — ${byIcao.size} aeroportos, ${runwayCount} pistas.`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
