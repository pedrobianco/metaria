/**
 * SDD-08 — resolver de aeroportos. `resolveAirport`/`runwaysOf` rodam contra
 * `fixtures/airports/test-index.json` (RNF-TST-1: sem rede, sem depender do índice real de
 * ~30 mil aeroportos gerado por scripts/build-airport-index.ts, que é gitignorado e não existe
 * num clone novo nem no CI). SBKP/SBGR na fixture usam os mesmos fatos reais (nome, município,
 * pistas) que o resto da suíte já assume — só o volume é reduzido.
 */

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { loadIndex, setIndexPath } from '../src/index-data.ts';
import { isAmbiguous, resolveAirport } from '../src/resolve.ts';
import { runwaysOf } from '../src/runways.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const FIXTURE_INDEX_PATH = path.join(REPO_ROOT, 'fixtures', 'airports', 'test-index.json');
const REAL_INDEX_PATH = path.join(REPO_ROOT, 'data', 'airports.index.json');
const REAL_INDEX_EXISTS = existsSync(REAL_INDEX_PATH);

setIndexPath(FIXTURE_INDEX_PATH);

describe('SDD-08 — resolveAirport', () => {
  it('CA-APT-1 / RF-APT-5: "SBKP" resolve por ICAO exato com confiança 1.00', () => {
    const results = resolveAirport('SBKP');
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ icao: 'SBKP', confidence: 1.0, matchedOn: 'icao' });
  });

  it('RF-APT-5: ICAO exato é case-insensitive', () => {
    expect(resolveAirport('sbkp')[0]?.icao).toBe('SBKP');
  });

  it('CA-APT-2 / RF-APT-8: "Viracopos" traz SBKP no topo por nome', () => {
    const results = resolveAirport('Viracopos');
    expect(results[0]).toMatchObject({ icao: 'SBKP', matchedOn: 'name' });
  });

  it('CA-APT-3 / RF-APT-7: "Campinas" traz SBKP no topo por município', () => {
    const results = resolveAirport('Campinas');
    expect(results[0]).toMatchObject({ icao: 'SBKP', matchedOn: 'municipality', confidence: 0.9 });
  });

  it('CA-APT-4 / RF-APT-11: "Cumbica" resolve para SBGR via keywords', () => {
    const results = resolveAirport('Cumbica');
    expect(results[0]).toMatchObject({ icao: 'SBGR', matchedOn: 'keywords' });
  });

  it('RF-APT-6: IATA exato ("VCP") resolve para SBKP com confiança 0.95', () => {
    const results = resolveAirport('VCP');
    expect(results[0]).toMatchObject({ icao: 'SBKP', confidence: 0.95, matchedOn: 'iata' });
  });

  it('CA-APT-6: consulta vazia ou só espaços devolve [] sem lançar', () => {
    expect(resolveAirport('')).toEqual([]);
    expect(resolveAirport('   ')).toEqual([]);
    expect(() => resolveAirport('')).not.toThrow();
  });

  it('RF-APT-10: "São Paulo" e "sao paulo" casam igual (sem acento, sem caixa)', () => {
    const withAccent = resolveAirport('São Paulo').map((r) => r.icao);
    const withoutAccent = resolveAirport('sao paulo').map((r) => r.icao);
    expect(withAccent).toEqual(withoutAccent);
    expect(withAccent.length).toBeGreaterThan(0);
  });

  it('RF-APT-9: consulta com erro de digitação ainda resolve por similaridade (fuzzy)', () => {
    const results = resolveAirport('Viracops'); // falta um "o"
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]).toMatchObject({ icao: 'SBKP', matchedOn: 'fuzzy' });
    expect(results[0]?.confidence).toBeGreaterThanOrEqual(0.4);
    expect(results[0]?.confidence).toBeLessThanOrEqual(0.7);
  });

  it('RF-APT-13 / isAmbiguous: nomes bem diferentes não são ambíguos', () => {
    expect(isAmbiguous(resolveAirport('Viracopos'))).toBe(false);
  });

  it('CA-APT-13 / RF-APT-13: dois candidatos de mesmo nível de confiança pedem desambiguação', () => {
    const results = resolveAirport('Santos');
    expect(isAmbiguous(results)).toBe(true);
  });

  it('isAmbiguous: menos de dois resultados nunca é ambíguo', () => {
    expect(isAmbiguous([])).toBe(false);
    expect(isAmbiguous(resolveAirport('SBKP'))).toBe(false);
  });

  it('opts.country filtra a busca por país', () => {
    const onlyBrazil = resolveAirport('Santos', { country: 'BR' });
    for (const r of onlyBrazil) expect(r.country).toBe('BR');
    expect(onlyBrazil.length).toBeGreaterThan(0);
  });

  it('opts.limit corta o número de resultados', () => {
    const results = resolveAirport('International', { limit: 3 });
    expect(results.length).toBeLessThanOrEqual(3);
  });

  function p95Of(fn: () => void, runs = 300): number {
    const samples: number[] = [];
    for (let i = 0; i < runs; i += 1) {
      const t0 = performance.now();
      fn();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    return samples[Math.floor(samples.length * 0.95)] ?? 0;
  }

  it('RNF-APT-2: p95 abaixo de 5 ms para ICAO, IATA, igualdade e prefixo', () => {
    // O caminho comum de busca-enquanto-digita: exato ou prefixo, nunca cai no fuzzy.
    const queries = ['SBKP', 'VCP', 'Campinas', 'Viracopos', 'sao paulo'];
    const p95 = p95Of(() => resolveAirport(queries[Math.floor(Math.random() * queries.length)] ?? 'SBKP'));
    expect(p95).toBeLessThan(5);
  });

  it('busca por similaridade (fuzzy) fica na casa de dezenas de ms, não segundos', () => {
    // RNF-APT-2 mira o caminho comum (acima). O leque de trigramas raros usado para achar
    // candidatos (RF-APT-9) evita escanear os ~30 mil aeroportos, mas ainda pontua mais do que
    // um match exato — não há meta numérica própria na spec para esse caminho, só "não trava".
    const queries = ['Guarulhos', 'Viracops', 'xyzabc123'];
    const p95 = p95Of(() => resolveAirport(queries[Math.floor(Math.random() * queries.length)] ?? 'xyzabc123'));
    expect(p95).toBeLessThan(50);
  });
});

describe('SDD-08 — loadIndex (RF-IPC-14)', () => {
  it('RF-IPC-14: carregado de forma preguiçosa e cacheado — a segunda chamada não relê o arquivo', () => {
    const first = loadIndex();
    const second = loadIndex();
    expect(second).toBe(first); // mesma referência: RF-APT-1 arquivo não é reaberto por chamada
  });
});

// RNF-APT-1 e o teto de RF-APT-2 (2000 registros) só fazem sentido contra o índice real de
// ~30 mil aeroportos — pula sem falhar quando ele não existe (clone novo, CI), mesmo motivo de
// sempre: gitignorado, gerado a partir da rede (RNF-TST-1). `describe.skipIf` (não `it.skipIf`)
// de propósito: scripts/check-traceability.ts só reconhece `it(`/`describe(` puros no regex que
// procura o ID citado no título — `it.skipIf(...)(` não bate.
describe.skipIf(!REAL_INDEX_EXISTS)('SDD-08 — geração do índice', () => {
  it('RF-APT-1: o script que gera o índice existe', () => {
    expect(existsSync(path.join(REPO_ROOT, 'scripts', 'build-airport-index.ts'))).toBe(true);
  });

  it('RNF-APT-1: o índice declara data de geração e origem', () => {
    setIndexPath(REAL_INDEX_PATH);
    const index = loadIndex();
    expect(index.generatedAt.length).toBeGreaterThan(0);
    expect(index.source.airports).toContain('ourairports-data');
    expect(index.source.runways).toContain('ourairports-data');
  });

  it('RF-APT-2: só entram large/medium/small com ICAO de 4 caracteres alfanuméricos', () => {
    setIndexPath(REAL_INDEX_PATH);
    const index = loadIndex();
    for (const a of index.airports.slice(0, 2000)) {
      expect(['large_airport', 'medium_airport', 'small_airport']).toContain(a.type);
      expect(a.icao).toMatch(/^[A-Z0-9]{4}$/);
    }
  });

  afterAll(() => setIndexPath(FIXTURE_INDEX_PATH));
});

describe('SDD-08 — runwaysOf', () => {
  it('CA-APT-5: SBKP tem pista 15 (128°) e 33 (308°), ambas headingRef TRUE', () => {
    const runways = runwaysOf('SBKP');
    expect(runways).toContainEqual(
      expect.objectContaining({ ident: '15', heading: 128, headingRef: 'TRUE' }),
    );
    expect(runways).toContainEqual(
      expect.objectContaining({ ident: '33', heading: 308, headingRef: 'TRUE' }),
    );
  });

  it('RF-APT-3: heading vem sempre de le/he_heading_degT, nunca magnético', () => {
    for (const r of runwaysOf('SBGR')) {
      expect(r.headingRef).toBe('TRUE');
    }
  });

  it('RF-APT-4: pistas fechadas continuam na lista, marcadas', () => {
    const runways = runwaysOf('SBKP');
    for (const r of runways) expect(typeof r.closed).toBe('boolean');
  });

  it('aeroporto inexistente devolve lista vazia', () => {
    expect(runwaysOf('ZZZZ')).toEqual([]);
  });
});
