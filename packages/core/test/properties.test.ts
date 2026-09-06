/** SDD-12 §Propriedades — CA-TST-1 a CA-TST-7. */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { normalizeRaw } from '../src/normalize.ts';
import { parseMetar } from '../src/parse.ts';
import { tokenize } from '../src/tokenizer.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const parse = (raw: string) => parseMetar(raw, { now: NOW });

const RUNS = 1500;

/** Gerador enviesado para o vocabulário METAR, onde os erros se escondem. */
const metarish = fc.stringMatching(/^[A-Z0-9/+\-* ]{0,80}$/);

describe('SDD-12 — invariantes do parser', () => {
  it('CA-TST-1 / RNF-GEN-2: nunca lança em LENIENT, para qualquer string', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(() => parse(s)).not.toThrow();
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-TST-1: nunca lança para entradas com cara de METAR', () => {
    fc.assert(
      fc.property(metarish, (s) => {
        expect(() => parse(s)).not.toThrow();
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-TST-2: preserva o texto bruto byte a byte', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(parse(s).raw).toBe(s);
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-TST-3: idempotente — parsear duas vezes dá o mesmo resultado', () => {
    fc.assert(
      fc.property(metarish, (s) => {
        expect(JSON.stringify(parse(s))).toBe(JSON.stringify(parse(s)));
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-TST-4: nenhum token some — não reconhecidos nunca excedem o total', () => {
    fc.assert(
      fc.property(metarish, (s) => {
        const total = tokenize(normalizeRaw(s).text).length;
        const obs = parse(s);
        expect(obs.diagnostics.unrecognized.length).toBeLessThanOrEqual(total);
        for (const entry of obs.diagnostics.unrecognized) {
          expect(entry.index).toBeGreaterThanOrEqual(0);
          expect(entry.index).toBeLessThan(total);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-MOD-1 / RNF-MOD-1: sobrevive ao ciclo JSON sem perda estrutural', () => {
    fc.assert(
      fc.property(metarish, (s) => {
        const obs = parse(s);
        expect(JSON.parse(JSON.stringify(obs))).toEqual(obs);
      }),
      { numRuns: RUNS },
    );
  });

  it('CA-TST-7 / RF-MOD-4: pressure.asCoded reconstrói o grupo original', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('Q', 'A'),
        fc.integer({ min: 0, max: 9999 }),
        (kind, digits) => {
          const group = `${kind}${String(digits).padStart(4, '0')}`;
          const obs = parse(`METAR SBKP 040200Z 10006KT CAVOK 20/14 ${group}`);
          expect(obs.pressure?.asCoded).toBe(group);
        },
      ),
      { numRuns: 400 },
    );
  });

  it('CA-TST-5 / RNF-ENG-1: p95 abaixo de 1 ms por informe', () => {
    const raw =
      'METAR UUEE 040230Z 24002MPS 220V280 9999 0400NW PRFG FEW001 11/10 Q1013 R24L/CLRD62 R24C/CLRD62 NOSIG RMK QBB050';
    const samples: number[] = [];
    for (let i = 0; i < 2000; i += 1) {
      const t0 = performance.now();
      parse(raw);
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const p95 = samples[Math.floor(samples.length * 0.95)] ?? 0;
    expect(p95).toBeLessThan(1);
  });
});

describe('SDD-12 — round-trip (CA-TST-6)', () => {
  const direction = fc.integer({ min: 1, max: 36 }).map((d) => d * 10);
  const speed = fc.integer({ min: 0, max: 99 });
  const temp = fc.integer({ min: -40, max: 50 });
  const qnh = fc.integer({ min: 900, max: 1080 });

  const pad = (n: number, size: number) => String(n).padStart(size, '0');
  const temperature = (t: number) => (t < 0 ? `M${pad(-t, 2)}` : pad(t, 2));

  it('gera, parseia e recupera o modelo', () => {
    fc.assert(
      fc.property(direction, speed, temp, temp, qnh, (dir, spd, t, td, q) => {
        const raw = `METAR SBKP 040200Z ${pad(dir, 3)}${pad(spd, 2)}KT 9999 ${temperature(t)}/${temperature(td)} Q${pad(q, 4)}`;
        const obs = parse(raw);

        expect(obs.wind?.direction).toBe(dir);
        expect(obs.wind?.speed).toBe(spd);
        expect(obs.temperatureC).toBe(t === 0 ? 0 : t);
        expect(obs.dewPointC).toBe(td === 0 ? 0 : td);
        expect(obs.pressure?.value).toBe(q);
        expect(obs.diagnostics.unrecognized).toHaveLength(0);
      }),
      { numRuns: 600 },
    );
  });
});
