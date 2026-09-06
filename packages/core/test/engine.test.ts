import { describe, expect, it } from 'vitest';
import { runReaders } from '../src/engine.ts';
import { normalizeRaw } from '../src/normalize.ts';
import { MetarParseError, parseMetar } from '../src/parse.ts';
import { CANONICAL_READERS } from '../src/readers/index.ts';
import { emptyDiagnostics, emptyObservation, type GroupReader, type ParseContext } from '../src/reader.ts';
import { TokenCursor, tokenize } from '../src/tokenizer.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const BASE = 'METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016';

const SAMPLES = [
  BASE,
  'METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012',
  'METAR UUEE 040230Z 24002MPS 220V280 9999 0400NW PRFG FEW001 11/10 Q1013 R24L/CLRD62 NOSIG RMK QBB050',
  'METAR KJFK 040151Z 21006KT 10SM FEW045 SCT150 BKN250 26/22 A2991 RMK AO2 SLP128 $',
  'lixo total sem sentido nenhum aqui',
  '',
];

describe('SDD-03 — motor de leitores', () => {
  it('CA-ENG-1 / RF-ENG-5: grupo desconhecido no meio não altera o resto do informe', () => {
    const clean = parseMetar(BASE, { now: NOW });
    const dirty = parseMetar('METAR SBKP 040200Z 10006KT ZZZZ99 CAVOK 20/14 Q1016', { now: NOW });

    expect(dirty.diagnostics.unrecognized).toEqual([{ token: 'ZZZZ99', index: 4 }]);
    expect(dirty.wind).toEqual(clean.wind);
    expect(dirty.temperatureC).toBe(clean.temperatureC);
    expect(dirty.pressure?.asCoded).toBe(clean.pressure?.asCoded);
    expect(dirty.cavok).toBe(true);
  });

  it('CA-ENG-2 / RF-ENG-2: o cursor sempre chega ao fim — nenhum token some', () => {
    for (const raw of SAMPLES) {
      const tokens = tokenize(normalizeRaw(raw).text);
      const cursor = new TokenCursor(tokens);
      const ctx: ParseContext = {
        mode: 'LENIENT',
        now: NOW,
        obs: emptyObservation(),
        diagnostics: emptyDiagnostics(),
      };
      runReaders(CANONICAL_READERS, cursor, ctx);

      expect(cursor.index).toBe(tokens.length);
      expect(ctx.diagnostics.unrecognized.length).toBeLessThanOrEqual(tokens.length);
      for (const entry of ctx.diagnostics.unrecognized) {
        expect(tokens[entry.index]?.value).toBe(entry.token);
      }
    }
  });

  it('CA-ENG-3 / RF-ENG-7: entradas aleatórias não lançam nem travam', () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+- ';
    for (let i = 0; i < 2000; i += 1) {
      let s = '';
      const length = 1 + (i % 60);
      for (let j = 0; j < length; j += 1) {
        s += alphabet[(i * 31 + j * 17) % alphabet.length];
      }
      expect(() => parseMetar(s, { now: NOW })).not.toThrow();
    }
  });

  it('RF-ENG-9 / RF-ENG-8: STRICT lança onde LENIENT acumula diagnóstico', () => {
    const raw = 'METAR SBKP 040200Z 10006KT ZZZZ99 CAVOK 20/14 Q1016';
    const lenient = parseMetar(raw, { now: NOW });
    expect(lenient.diagnostics.strictModeWouldFail).toBe(true);
    expect(() => parseMetar(raw, { now: NOW, mode: 'STRICT' })).toThrow(MetarParseError);
  });

  it('RF-ENG-8: STRICT expõe a observação no erro', () => {
    try {
      parseMetar('METAR SBKP 040200Z ZZZZ99', { now: NOW, mode: 'STRICT' });
      expect.unreachable('deveria ter lançado');
    } catch (error) {
      expect(error).toBeInstanceOf(MetarParseError);
      expect((error as MetarParseError).observation.station?.icao).toBe('SBKP');
    }
  });

  it('RF-ENG-4 / RF-RDR-16: leitor repetível respeita o máximo de ocorrências', () => {
    // ICA 3.2.7.2 — no máximo 4 grupos de RVR
    const raw =
      'METAR SBKP 040200Z 10006KT 0500 R15/0400 R33/0450 R15L/0500 R15R/0550 R33L/0600 20/14 Q1016';
    const obs = parseMetar(raw, { now: NOW });
    expect(obs.rvr).toHaveLength(4);
    expect(obs.diagnostics.unrecognized.map((u) => u.token)).toContain('R33L/0600');
  });

  it('RF-ENG-3: índice monotônico — um "9999" espúrio depois da visibilidade não vira uma segunda visibilidade', () => {
    // O leitor de visibilidade não é repetível e o índice já avançou por ele;
    // um token igual mais adiante não pode retroceder e casar de novo.
    const obs = parseMetar('METAR SBKP 040200Z 10006KT 9999 20/14 Q1016 9999', { now: NOW });
    expect(obs.visibility).toMatchObject({ value: 10000, source: 'PARSED' });
    expect(obs.diagnostics.unrecognized.map((u) => u.token)).toContain('9999');
  });

  it('RF-ENG-6: trava de segurança avança o cursor mesmo se um leitor não consumir nada', () => {
    const brokenReader: GroupReader = {
      id: 'broken',
      repeatable: false,
      matches: () => true,
      read: () => {
        // não consome nenhum token — é exatamente o caso que a trava cobre
      },
    };
    const cursor = new TokenCursor(tokenize(normalizeRaw('METAR SBKP').text));
    const ctx: ParseContext = {
      mode: 'LENIENT',
      now: NOW,
      obs: emptyObservation(),
      diagnostics: emptyDiagnostics(),
    };

    runReaders([brokenReader], cursor, ctx);

    expect(cursor.hasMore()).toBe(false);
    expect(cursor.index).toBe(2);
  });
});
