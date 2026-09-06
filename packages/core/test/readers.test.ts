/** SDD-12 — os 50 casos obrigatórios, agrupados por leitor (SDD-04). */

import { describe, expect, it } from 'vitest';
import { parseMetar } from '../src/parse.ts';
import { UNKNOWN, isUnknown } from '../src/types.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const parse = (raw: string) => parseMetar(raw, { now: NOW });

const HEAD = 'METAR SBKP 040200Z';

describe('SDD-04 §Cabeçalho', () => {
  it('RF-RDR-1: METAR normal', () => {
    const o = parse('METAR SBGR 040200Z 08004KT CAVOK 17/14 Q1017');
    expect(o.reportType).toBe('METAR');
    expect(o.station?.icao).toBe('SBGR');
    expect(o.diagnostics.unrecognized).toHaveLength(0);
  });

  it('RF-RDR-1: SPECI', () => {
    expect(parse('SPECI SBKP 041520Z 10006KT CAVOK 20/14 Q1016').reportType).toBe('SPECI');
  });

  it('RF-RDR-1: informe sem o nome do código assume METAR', () => {
    const o = parse('SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    expect(o.reportType).toBe('METAR');
    expect(o.station?.icao).toBe('SBKP');
  });

  it('RF-RDR-2: COR marca informe corrigido', () => {
    expect(parse('METAR COR SBKP 040200Z 10006KT CAVOK 20/14 Q1016').modifiers.corrected).toBe(true);
  });

  it('RF-RDR-3: palavra reservada não vira indicador de localidade', () => {
    const o = parse('METAR 040200Z AUTO 10006KT CAVOK 20/14 Q1016');
    expect(o.station).toBeUndefined();
    expect(o.modifiers.automated).toBe(true);
  });

  it('RF-RDR-4 / RF-RDR-7: reconstrói o instante a partir do dia', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016`);
    expect(o.observedAt).toMatchObject({ dayOfMonth: 4, hourUtc: 2, minuteUtc: 0 });
    expect(o.observedAt?.resolvedUtc).toBe('2026-09-04T02:00:00.000Z');
    expect(o.observedAt?.resolutionConfidence).toBe('INFERRED');
  });

  it('RF-RDR-7: virada de mês — dia 31 recebido no dia 01', () => {
    const o = parseMetar('METAR SBKP 312300Z 10006KT CAVOK 20/14 Q1016', {
      now: new Date('2026-09-01T00:30:00Z'),
    });
    expect(o.observedAt?.resolvedUtc).toBe('2026-08-31T23:00:00.000Z');
  });

  it('RF-RDR-7: instante do provedor produz confiança EXACT', () => {
    const o = parseMetar(`${HEAD} 10006KT CAVOK 20/14 Q1016`, {
      now: NOW,
      observedAt: new Date('2026-09-04T02:00:00Z'),
    });
    expect(o.observedAt?.resolutionConfidence).toBe('EXACT');
  });

  it('RF-RDR-5: NIL encerra o informe', () => {
    const o = parse(`${HEAD} NIL`);
    expect(o.modifiers.missing).toBe(true);
    expect(o.wind).toBeUndefined();
  });

  it('RF-RDR-6: AUTO', () => {
    expect(parse('METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012').modifiers.automated)
      .toBe(true);
  });

  it('RF-MOD-7 / caso 50: informe truncado não lança e não inventa hora', () => {
    const o = parse('METAR SBKP 0402');
    expect(o.station?.icao).toBe('SBKP');
    expect(o.observedAt).toBeUndefined();
  });
});

describe('SDD-04 §Vento', () => {
  it('RF-RDR-8: direção, velocidade e unidade', () => {
    const w = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016`).wind;
    expect(w).toMatchObject({ direction: 100, speed: 6, unit: 'KT', variable: false, calm: false });
  });

  it('RF-RDR-8: VRB', () => {
    const w = parse(`${HEAD} VRB03KT CAVOK 20/14 Q1016`).wind;
    expect(w?.variable).toBe(true);
    expect(w?.direction).toBeUndefined();
    expect(w?.speed).toBe(3);
  });

  it('RF-RDR-8: rajadas', () => {
    const w = parse('METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012').wind;
    expect(w).toMatchObject({ direction: 230, speed: 18, gust: 29 });
  });

  it('RF-RDR-8: calmaria', () => {
    const w = parse(`${HEAD} 00000KT CAVOK 20/14 Q1016`).wind;
    expect(w?.calm).toBe(true);
    expect(w?.speed).toBe(0);
  });

  it('RF-RDR-8: velocidade de 100 kt ou mais (P99)', () => {
    const w = parse(`${HEAD} 240P99KT CAVOK 20/14 Q1016`).wind;
    expect(w?.speed).toBe(99);
    expect(w?.speedQualifier).toBe('ABOVE');
  });

  it('RF-RDR-8: unidade MPS', () => {
    const w = parse('METAR UUEE 040230Z 24002MPS 9999 FEW001 11/10 Q1013').wind;
    expect(w).toMatchObject({ direction: 240, speed: 2, unit: 'MPS' });
  });

  it('RF-RDR-8: sensor inoperante', () => {
    const w = parse(`${HEAD} /////KT 9999 20/14 Q1016`).wind;
    expect(isUnknown(w?.direction)).toBe(true);
    expect(isUnknown(w?.speed)).toBe(true);
  });

  it('RF-RDR-9: grupo de direção variável', () => {
    const w = parse('METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018 NOSIG').wind;
    expect(w?.variation).toEqual({ from: 200, to: 260 });
  });
});

describe('SDD-04 §Visibilidade', () => {
  it('RF-RDR-10: CAVOK preenche visibilidade, nuvens e tempo (RF-MOD-3)', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016`);
    expect(o.cavok).toBe(true);
    expect(o.visibility).toMatchObject({
      value: 10000,
      unit: 'M',
      qualifier: 'GREATER_OR_EQUAL',
      source: 'CAVOK',
    });
    expect(o.clouds).toHaveLength(0);
    expect(o.weather).toHaveLength(0);
    expect(o.cloudInterpretation).toBe('CAVOK');
  });

  it('RF-RDR-11: 9999 significa 10 km ou mais', () => {
    const v = parse(`${HEAD} 10006KT 9999 20/14 Q1016`).visibility;
    expect(v).toMatchObject({ value: 10000, qualifier: 'GREATER_OR_EQUAL' });
  });

  it('RF-RDR-11: visibilidade baixa em metros', () => {
    expect(parse(`${HEAD} 10006KT 0800 FG 20/14 Q1016`).visibility?.value).toBe(800);
  });

  it('RF-RDR-11: NDV', () => {
    expect(parse(`${HEAD} 10006KT 9999NDV 20/14 Q1016`).visibility?.directionalVariation)
      .toBe('NDV');
  });

  it('RF-RDR-12: visibilidade desconhecida', () => {
    expect(isUnknown(parse(`${HEAD} 10006KT //// 20/14 Q1016`).visibility?.value)).toBe(true);
  });

  it('RF-RDR-13: milhas terrestres inteiras', () => {
    const v = parse('METAR KJFK 040151Z 21006KT 10SM FEW045 26/22 A2991').visibility;
    expect(v).toMatchObject({ value: 10, unit: 'SM' });
  });

  it('CA-RDR-3 / RF-ENG-1: `1 1/2SM` consome dois tokens', () => {
    const o = parse('METAR KJFK 040151Z 21006KT 1 1/2SM BR FEW005 26/22 A2991');
    expect(o.visibility).toMatchObject({ value: 1.5, unit: 'SM' });
    expect(o.diagnostics.unrecognized).toHaveLength(0);
  });

  it('RF-RDR-13: fração isolada e prefixo M', () => {
    expect(parse('METAR KJFK 040151Z 21006KT 1/2SM FG 26/22 A2991').visibility?.value).toBe(0.5);
    const m = parse('METAR KJFK 040151Z 21006KT M1/4SM FG 26/22 A2991').visibility;
    expect(m).toMatchObject({ value: 0.25, qualifier: 'LESS_THAN' });
  });

  it('RF-RDR-14: visibilidade mínima com direção', () => {
    const v = parse('METAR UUEE 040230Z 24002MPS 9999 0400NW PRFG FEW001 11/10 Q1013').visibility;
    expect(v?.minimum).toEqual({ value: 400, direction: 'NW' });
  });
});

describe('SDD-04 §RVR', () => {
  it('RF-RDR-15: grupo simples com tendência', () => {
    const o = parse(`${HEAD} 10006KT 0800 R15/0800N FG 20/14 Q1016`);
    expect(o.rvr[0]).toMatchObject({ runway: '15', value: 800, unit: 'M', tendency: 'N' });
  });

  it('RF-RDR-15: prefixos P e M em grupos múltiplos', () => {
    const o = parse(`${HEAD} 10006KT 0500 R09L/M0050 R09R/P2000U FG 20/14 Q1016`);
    expect(o.rvr[0]).toMatchObject({ runway: '09L', value: 50, qualifier: 'BELOW' });
    expect(o.rvr[1]).toMatchObject({ runway: '09R', value: 2000, qualifier: 'ABOVE', tendency: 'U' });
  });

  it('RF-RDR-15: RVR variável', () => {
    const o = parse(`${HEAD} 10006KT 0700 R24/0600V1000U FG 20/14 Q1016`);
    expect(o.rvr[0]).toMatchObject({ value: 600, variableTo: 1000, tendency: 'U' });
  });

  it('RF-RDR-15: RVR em pés', () => {
    const o = parse('METAR KJFK 040151Z 21006KT 1/2SM R04R/2000FT FG 26/22 A2991');
    expect(o.rvr[0]).toMatchObject({ runway: '04R', value: 2000, unit: 'FT' });
  });
});

describe('SDD-04 §Tempo presente', () => {
  const wx = (token: string) => parse(`${HEAD} 10006KT 3000 ${token} 20/14 Q1016`).weather[0];

  it('RF-RDR-19: intensidade leve, moderada e forte', () => {
    expect(wx('RA')?.intensity).toBe('MODERATE');
    expect(wx('-RA')?.intensity).toBe('LIGHT');
    expect(wx('+RA')?.intensity).toBe('HEAVY');
  });

  it('RF-RDR-20: pancada de chuva forte', () => {
    expect(wx('+SHRA')).toMatchObject({ intensity: 'HEAVY', descriptor: 'SH', phenomena: ['RA'] });
  });

  it('RF-RDR-20: trovoada isolada, com chuva e com granizo', () => {
    expect(wx('TS')).toMatchObject({ descriptor: 'TS', phenomena: [] });
    expect(wx('TSRA')).toMatchObject({ descriptor: 'TS', phenomena: ['RA'] });
    expect(wx('+TSRAGR')).toMatchObject({
      intensity: 'HEAVY',
      descriptor: 'TS',
      phenomena: ['RA', 'GR'],
    });
  });

  it('RF-RDR-19: trovoada na vizinhança não leva intensidade', () => {
    const g = wx('VCTS');
    expect(g?.proximity).toBe(true);
    expect(g?.intensity).toBeUndefined();
  });

  it('RF-RDR-20: nevoeiro em suas formas', () => {
    expect(wx('FG')).toMatchObject({ phenomena: ['FG'] });
    expect(wx('MIFG')).toMatchObject({ descriptor: 'MI', phenomena: ['FG'] });
    expect(wx('BCFG')).toMatchObject({ descriptor: 'BC', phenomena: ['FG'] });
    expect(wx('PRFG')).toMatchObject({ descriptor: 'PR', phenomena: ['FG'] });
    expect(wx('FZFG')).toMatchObject({ descriptor: 'FZ', phenomena: ['FG'] });
  });

  it('RF-RDR-20: neve e neve soprada', () => {
    expect(wx('SN')).toMatchObject({ phenomena: ['SN'] });
    expect(wx('BLSN')).toMatchObject({ descriptor: 'BL', phenomena: ['SN'] });
    const o = parse(`${HEAD} 10006KT 3000 SN BLSN M02/M05 Q1016`);
    expect(o.weather).toHaveLength(2);
  });

  it('RF-RDR-20: poeira e areia', () => {
    expect(wx('DU')).toMatchObject({ phenomena: ['DU'] });
    expect(wx('BLSA')).toMatchObject({ descriptor: 'BL', phenomena: ['SA'] });
    expect(wx('+DS')).toMatchObject({ intensity: 'HEAVY', phenomena: ['DS'] });
    expect(wx('PO')).toMatchObject({ phenomena: ['PO'] });
  });

  it('RF-RDR-18: tempo presente não observável', () => {
    expect(wx('//')?.unknown).toBe(true);
  });

  it('RF-RDR-21: no máximo três grupos no corpo', () => {
    const o = parse(`${HEAD} 10006KT 3000 -RA BR FG HZ 20/14 Q1016`);
    expect(o.weather).toHaveLength(3);
  });

  it('RF-RDR-22: tempo recente, sem intensidade', () => {
    const o = parse(`${HEAD} 10006KT 9999 20/14 Q1016 RERA RETS REFZRA`);
    expect(o.supplementary.recentWeather.map((g) => g.raw)).toEqual(['RERA', 'RETS', 'REFZRA']);
    expect(o.supplementary.recentWeather[0]?.intensity).toBeUndefined();
    expect(o.supplementary.recentWeather[2]).toMatchObject({
      descriptor: 'FZ',
      phenomena: ['RA'],
      recent: true,
    });
  });
});

describe('SDD-04 §Nuvens', () => {
  it('RF-RDR-24: várias camadas com oitavos', () => {
    const o = parse('METAR KJFK 040151Z 21006KT 10SM FEW045 SCT150 BKN250 26/22 A2991');
    expect(o.clouds).toHaveLength(3);
    expect(o.clouds[0]).toMatchObject({ amount: 'FEW', baseFt: 4500, oktas: [1, 2] });
    expect(o.clouds[1]).toMatchObject({ amount: 'SCT', baseFt: 15000, oktas: [3, 4] });
    expect(o.clouds[2]).toMatchObject({ amount: 'BKN', baseFt: 25000, oktas: [5, 7] });
  });

  it('RF-RDR-24: CB e TCU', () => {
    expect(parse(`${HEAD} 10006KT 9999 SCT018CB 20/14 Q1016`).clouds[0]).toMatchObject({
      amount: 'SCT',
      baseFt: 1800,
      type: 'CB',
    });
    expect(parse(`${HEAD} 10006KT 9999 BKN025TCU 20/14 Q1016`).clouds[0]?.type).toBe('TCU');
  });

  it('RF-RDR-24: altura desconhecida (BKN///)', () => {
    const layer = parse('METAR RJTT 040230Z 08004KT 9999 FEW030 BKN/// 26/22 Q1010 NOSIG').clouds[1];
    expect(layer?.amount).toBe('BKN');
    expect(layer?.baseFt).toEqual(UNKNOWN);
  });

  it('RF-RDR-24: //////CB — trovão com base indeterminável', () => {
    const layer = parse(`${HEAD} 10006KT 9999 //////CB 20/14 Q1016`).clouds[0];
    expect(layer).toMatchObject({ amount: 'UNKNOWN', type: 'CB' });
    expect(layer?.baseFt).toEqual(UNKNOWN);
  });

  it('RF-RDR-25: visibilidade vertical', () => {
    expect(parse(`${HEAD} 10006KT 0200 FG VV002 20/14 Q1016`).verticalVisibilityFt).toBe(200);
    expect(parse(`${HEAD} 10006KT 0200 FG VV/// 20/14 Q1016`).verticalVisibilityFt).toEqual(UNKNOWN);
  });

  it('RF-RDR-27: no máximo 6 grupos de nuvem', () => {
    const o = parse(
      `${HEAD} 10006KT 9999 FEW010 FEW011 FEW012 FEW013 FEW014 FEW015 FEW016 20/14 Q1016`,
    );
    expect(o.clouds).toHaveLength(6);
    expect(o.diagnostics.unrecognized.map((u) => u.token)).toContain('FEW016');
  });

  it('RF-RDR-26: NSC, NCD, SKC e CLR', () => {
    for (const code of ['NSC', 'NCD', 'SKC', 'CLR'] as const) {
      const o = parse(`${HEAD} 10006KT 9999 ${code} 20/14 Q1016`);
      expect(o.cloudInterpretation).toBe(code);
      expect(o.clouds).toHaveLength(0);
    }
  });
});

describe('SDD-04 §Temperatura e pressão', () => {
  it('RF-RDR-28: temperatura e orvalho negativos', () => {
    const o = parse(`${HEAD} 10006KT 9999 M05/M12 Q1016`);
    expect(o.temperatureC).toBe(-5);
    expect(o.dewPointC).toBe(-12);
  });

  it('CA-RDR-2: M00 vale 0 mas gera aviso; 00 não gera', () => {
    const comM = parse(`${HEAD} 10006KT 9999 M00/M02 Q1016`);
    expect(comM.temperatureC).toBe(0);
    expect(comM.diagnostics.warnings.map((w) => w.code)).toContain('W_TEMP_NEGATIVE_ZERO');

    const semM = parse(`${HEAD} 10006KT 9999 00/M02 Q1016`);
    expect(semM.temperatureC).toBe(0);
    expect(semM.diagnostics.warnings.map((w) => w.code)).not.toContain('W_TEMP_NEGATIVE_ZERO');
  });

  it('RF-RDR-28: valores desconhecidos', () => {
    const o = parse(`${HEAD} 10006KT 9999 ///// Q1016`);
    expect(isUnknown(o.temperatureC)).toBe(true);
    expect(isUnknown(o.dewPointC)).toBe(true);
  });

  it('RF-RDR-29: QNH em hectopascais', () => {
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016`).pressure).toMatchObject({
      value: 1016,
      unit: 'hPa',
      asCoded: 'Q1016',
    });
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q0995`).pressure?.value).toBe(995);
  });

  it('RF-RDR-29: altímetro em polegadas de mercúrio', () => {
    expect(parse('METAR KJFK 040151Z 21006KT 10SM FEW045 26/22 A2991').pressure).toMatchObject({
      value: 29.91,
      unit: 'inHg',
      asCoded: 'A2991',
    });
  });
});

describe('SDD-04 §Suplementares', () => {
  it('RF-RDR-30: cortante em pista específica e em todas', () => {
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 WS R15`).supplementary.windShear)
      .toMatchObject({ allRunways: false, runways: ['15'] });
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 WS ALL RWY`).supplementary.windShear?.allRunways)
      .toBe(true);
  });

  it('RF-RDR-31: temperatura do mar e estado do mar', () => {
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 W15/S2`).supplementary.sea)
      .toMatchObject({ temperatureC: 15, state: 2 });
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 W15/H12`).supplementary.sea?.waveHeightDm)
      .toBe(12);
  });

  it('CA-RDR-4: estado de pista vai para runwayState, não para RVR', () => {
    const o = parse(
      'METAR UUEE 040230Z 24002MPS 9999 FEW001 11/10 Q1013 R24L/CLRD62 R24C/CLRD62 NOSIG',
    );
    expect(o.rvr).toHaveLength(0);
    expect(o.supplementary.runwayState.map((r) => r.runway)).toEqual(['24L', '24C']);
    expect(o.supplementary.runwayState[0]?.cleared).toBe(true);
  });

  it('RF-RDR-32: R/SNOCLO', () => {
    const o = parse(`${HEAD} 10006KT 9999 M02/M05 Q1016 R/SNOCLO`);
    expect(o.supplementary.runwayState[0]).toMatchObject({ runway: 'ALL', snoclo: true });
  });
});

describe('SDD-04 §Tendência', () => {
  it('RF-RDR-33: NOSIG', () => {
    const o = parse('METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018 NOSIG');
    expect(o.trends).toEqual([{ kind: 'NOSIG' }]);
  });

  it('RF-RDR-34 / RF-RDR-35: BECMG com FM e TL', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 BECMG FM1030 TL1130 25015G28KT`);
    expect(o.trends[0]).toMatchObject({ kind: 'BECMG', from: '1030', till: '1130' });
    expect(o.trends[0]?.forecast?.wind).toMatchObject({ direction: 250, speed: 15, gust: 28 });
  });

  it('RF-RDR-36: TEMPO reprocessa visibilidade, tempo e nuvens', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 TEMPO 3000 SHRA BKN012`);
    const f = o.trends[0]?.forecast;
    expect(o.trends[0]?.kind).toBe('TEMPO');
    expect(f?.visibility?.value).toBe(3000);
    expect(f?.weather[0]).toMatchObject({ descriptor: 'SH', phenomena: ['RA'] });
    expect(f?.clouds[0]).toMatchObject({ amount: 'BKN', baseFt: 1200 });
  });

  it('RF-RDR-23: NSW dentro da tendência', () => {
    const o = parse(`${HEAD} 10006KT 3000 -RA 20/14 Q1016 TEMPO NSW`);
    expect(o.trends[0]?.noSignificantWeather).toBe(true);
  });

  it('RF-MOD-5 / RF-ENG-11: mais de um grupo de tendência', () => {
    const o = parse(`${HEAD} 10006KT CAVOK 20/14 Q1016 BECMG FM1030 SCT020 TEMPO 3000 SHRA`);
    expect(o.trends.map((t) => t.kind)).toEqual(['BECMG', 'TEMPO']);
  });
});

describe('SDD-04 §Remarks', () => {
  it('RF-RDR-37 / RF-MOD-6 / RF-ENG-10: RMK dos EUA é preservado sem interpretação', () => {
    const o = parse(
      'METAR KJFK 040151Z 21006KT 10SM FEW045 SCT150 BKN250 26/22 A2991 RMK AO2 SLP128 T02560222 $',
    );
    expect(o.remarks?.raw).toBe('AO2 SLP128 T02560222 $');
    expect(o.diagnostics.unrecognized).toHaveLength(0);
  });

  it('RF-RDR-37: RMK nacional', () => {
    const o = parse('METAR UUEE 040230Z 24002MPS 9999 FEW001 11/10 Q1013 NOSIG RMK QBB050');
    expect(o.remarks?.raw).toBe('QBB050');
  });
});

describe('Informes reais coletados em 04/09/2026', () => {
  const REAL = [
    'METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016',
    'METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012',
    'METAR KDEN 040153Z 10014KT 10SM FEW100 26/03 A2994 RMK AO2 SLP0523 T02610033',
    'METAR KJFK 040151Z 21006KT 10SM FEW045 SCT150 BKN250 26/22 A2991 RMK AO2 SLP128 T02560222 $',
    'METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018 NOSIG',
    'METAR PANC 040153Z 30005KT 10SM OVC041 14/09 A3010 RMK AO2 SLP194 T01440094',
    'METAR RJTT 040230Z 08004KT 9999 FEW030 BKN/// 26/22 Q1010 NOSIG',
    'METAR SBGR 040200Z 08004KT CAVOK 17/14 Q1017',
    'METAR UUEE 040230Z 24002MPS 220V280 9999 0400NW PRFG FEW001 11/10 Q1013 R24L/CLRD62 R24C/CLRD62 NOSIG RMK QBB050',
  ];

  it.each(REAL)('não deixa token órfão: %s', (raw) => {
    expect(parse(raw).diagnostics.unrecognized).toHaveLength(0);
  });
});
