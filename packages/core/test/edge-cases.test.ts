/** Casos de borda e helpers — fecha as lacunas de cobertura exigidas por SDD-12. */

import { describe, expect, it } from 'vitest';
import { MetarParseError, parseMetar } from '../src/parse.ts';
import { parseWeatherToken } from '../src/readers/weather.ts';
import { TokenCursor, tokenize } from '../src/tokenizer.ts';
import { UNKNOWN, isPresent, isUnknown, valueOf } from '../src/types.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const parse = (raw: string) => parseMetar(raw, { now: NOW });
const HEAD = 'METAR SBKP 040200Z';

describe('SDD-01 — helpers do modelo (RF-MOD-2)', () => {
  it('RF-MOD-1 / RNF-GEN-3: distingue presente, ausente e desconhecido', () => {
    expect(isPresent(5)).toBe(true);
    expect(isPresent(undefined)).toBe(false);
    expect(isPresent(UNKNOWN)).toBe(false);

    expect(isUnknown(UNKNOWN)).toBe(true);
    expect(isUnknown(null)).toBe(false);
    expect(isUnknown(5)).toBe(false);
    expect(isUnknown({})).toBe(false);

    expect(valueOf(5)).toBe(5);
    expect(valueOf(UNKNOWN)).toBeUndefined();
    expect(valueOf(undefined)).toBeUndefined();
  });
});

describe('SDD-02 — cursor (RF-TOK-3, RF-TOK-4)', () => {
  const cursor = () => new TokenCursor(tokenize('METAR SBKP 040200Z'));

  it('peek fora da faixa devolve undefined e string vazia', () => {
    const c = cursor();
    expect(c.peek(99)).toBeUndefined();
    expect(c.peekValue(99)).toBe('');
  });

  it('consume além do fim para no último token', () => {
    const c = cursor();
    expect(c.consume(99)).toHaveLength(3);
    expect(c.hasMore()).toBe(false);
    expect(c.next()).toBeUndefined();
  });

  it('seek é limitado às bordas', () => {
    const c = cursor();
    c.seek(-5);
    expect(c.index).toBe(0);
    c.seek(999);
    expect(c.index).toBe(3);
    expect(c.rest()).toHaveLength(0);
  });
});

describe('SDD-04 — bordas dos leitores', () => {
  it('RF-RDR-5: tokens após NIL viram diagnóstico', () => {
    const o = parse(`${HEAD} NIL 10006KT CAVOK`);
    expect(o.modifiers.missing).toBe(true);
    expect(o.diagnostics.unrecognized.map((u) => u.token)).toEqual(['10006KT', 'CAVOK']);
  });

  it('RF-RDR-26: CAVOK já definiu a interpretação e NSC não sobrescreve', () => {
    const o = parse(`${HEAD} 10006KT CAVOK NSC 20/14 Q1016`);
    expect(o.cloudInterpretation).toBe('CAVOK');
  });

  it('RF-RDR-29: o primeiro grupo de pressão prevalece', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 A2991`);
    expect(o.pressure).toMatchObject({ unit: 'hPa', asCoded: 'Q1016' });
  });

  it('RF-RDR-29: pressão desconhecida', () => {
    expect(isUnknown(parse(`${HEAD} 10006KT CAVOK 20/14 Q////`).pressure?.value)).toBe(true);
  });

  it('RF-RDR-8: rajada acima de 99 kt', () => {
    const w = parse(`${HEAD} 240P99GP99KT CAVOK 20/14 Q1016`).wind;
    expect(w?.gust).toBe(99);
    expect(w?.gustQualifier).toBe('ABOVE');
  });

  it('RF-RDR-9: variação sem grupo de vento anterior não é consumida', () => {
    const o = parse('METAR SBKP 040200Z 200V260 CAVOK 20/14 Q1016');
    expect(o.wind).toBeUndefined();
    expect(o.diagnostics.unrecognized.map((u) => u.token)).toContain('200V260');
  });

  it('RF-RDR-13: visibilidade em milhas com prefixo P', () => {
    const v = parse('METAR KJFK 040151Z 21006KT P6SM FEW045 26/22 A2991').visibility;
    expect(v).toMatchObject({ value: 6, unit: 'SM', qualifier: 'GREATER_OR_EQUAL' });
  });

  it('RF-RDR-15: RVR variável com prefixo no segundo valor', () => {
    const o = parse(`${HEAD} 10006KT 0500 R24/0600VP2000 FG 20/14 Q1016`);
    expect(o.rvr[0]).toMatchObject({ value: 600, variableTo: 2000 });
  });

  it('RF-RDR-31: mar com temperatura e estado desconhecidos', () => {
    const sea = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 W///S/`).supplementary.sea;
    expect(isUnknown(sea?.temperatureC)).toBe(true);
    expect(isUnknown(sea?.state)).toBe(true);
  });

  it('RF-RDR-31: temperatura do mar negativa', () => {
    const sea = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 WM02/S3`).supplementary.sea;
    expect(sea?.temperatureC).toBe(-2);
  });

  it('RF-RDR-32: estado de pista com carga numérica de seis dígitos', () => {
    const o = parse(`${HEAD} 10006KT 9999 M02/M05 Q1016 R24/290155`);
    expect(o.supplementary.runwayState[0]).toMatchObject({ runway: '24', raw: 'R24/290155' });
    expect(o.supplementary.runwayState[0]?.cleared).toBeUndefined();
  });

  it('RF-RDR-32: SNOCLO isolado', () => {
    const o = parse(`${HEAD} 10006KT 9999 M02/M05 Q1016 SNOCLO`);
    expect(o.supplementary.runwayState[0]).toMatchObject({ runway: 'ALL', snoclo: true });
  });

  it('RF-RDR-30: cortante em várias pistas', () => {
    const ws = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 WS R15 WS RWY33`).supplementary.windShear;
    expect(ws?.runways).toEqual(['15', '33']);
  });

  it('RF-RDR-35: tendência com hora exata (AT)', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 BECMG AT1100 SCT020`);
    expect(o.trends[0]).toMatchObject({ kind: 'BECMG', at: '1100' });
  });

  it('RF-RDR-34: tendência sem grupos previstos', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 BECMG`);
    expect(o.trends[0]).toEqual({ kind: 'BECMG' });
  });

  it('RF-RDR-36: tendência com CAVOK e visibilidade vertical', () => {
    const a = parse(`${HEAD} 10006KT 3000 BR 20/14 Q1016 BECMG CAVOK`);
    expect(a.trends[0]?.forecast?.cavok).toBe(true);

    const b = parse(`${HEAD} 10006KT 3000 BR 20/14 Q1016 TEMPO 0200 FG VV002`);
    expect(b.trends[0]?.forecast?.verticalVisibilityFt).toBe(200);

    const c = parse(`${HEAD} 10006KT 3000 BR 20/14 Q1016 BECMG NSC`);
    expect(c.trends[0]?.forecast?.cloudInterpretation).toBe('NSC');
  });

  it('RF-RDR-37: RMK vazio', () => {
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 RMK`).remarks?.raw).toBe('');
  });

  it('RF-RDR-17: token curto ou inválido não é tempo presente', () => {
    expect(parseWeatherToken('')).toBeUndefined();
    expect(parseWeatherToken('X')).toBeUndefined();
    expect(parseWeatherToken('VC')).toBeUndefined();
    expect(parseWeatherToken('ZZZZ')).toBeUndefined();
  });

  it('RF-RDR-7: data inválida não produz instante resolvido', () => {
    const o = parse('METAR SBKP 409900Z 10006KT CAVOK 20/14 Q1016');
    expect(o.observedAt?.resolvedUtc).toBeUndefined();
    expect(o.observedAt?.resolutionConfidence).toBe('INFERRED');
  });

  it('RF-RDR-7: informe do futuro próximo cai no mês anterior', () => {
    const o = parseMetar('METAR SBKP 052300Z 10006KT CAVOK 20/14 Q1016', {
      now: new Date('2026-09-01T02:00:00Z'),
    });
    expect(o.observedAt?.resolvedUtc).toBe('2026-08-05T23:00:00.000Z');
  });
});

describe('SDD-03 — modo STRICT', () => {
  it('RF-ENG-8: aviso de validação também derruba STRICT', () => {
    expect(() => parseMetar(`${HEAD} 10006KT 9999 BR 20/14 Q1016`, { now: NOW, mode: 'STRICT' }))
      .toThrow(MetarParseError);
  });

  it('RF-ENG-7: informe limpo passa em STRICT', () => {
    expect(() =>
      parseMetar(`${HEAD} 10006KT CAVOK 20/14 Q1016`, { now: NOW, mode: 'STRICT' }),
    ).not.toThrow();
  });

  it('RNF-GEN-1: sem `now`, o parser usa o relógio só como padrão', () => {
    expect(() => parseMetar(`${HEAD} 10006KT CAVOK 20/14 Q1016`)).not.toThrow();
  });
});
