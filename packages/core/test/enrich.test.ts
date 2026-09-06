/** SDD-06 — enrichment: derivações e componentes de vento. */

import { describe, expect, it } from 'vitest';
import { enrich, runwayComponentsFor, windComponents } from '../src/enrich/index.ts';
import { parseMetar } from '../src/parse.ts';
import { UNKNOWN } from '../src/types.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const parse = (raw: string) => parseMetar(raw, { now: NOW });

const SBKP_15 = { ident: '15', heading: 128, headingRef: 'TRUE' as const };
const SBKP_33 = { ident: '33', heading: 308, headingRef: 'TRUE' as const };

describe('SDD-06 — windComponents (RF-ENR-12)', () => {
  it('CA-ENR-1: SBKP pista 15, vento 10006KT — proa ~5,4 kt, cruzado ~2,6 kt pela esquerda', () => {
    const c = windComponents(100, 6, 128);
    expect(c.headwind).toBeCloseTo(5.4, 0);
    expect(c.crosswind).toBeCloseTo(2.6, 0);
    expect(c.side).toBe('LEFT');
  });

  it('CA-ENR-6: eixo exato — θ = 0 é proa pura, θ = 180 é cauda pura, sem cruzado', () => {
    const headOn = windComponents(128, 10, 128); // vento alinhado com a pista
    expect(headOn.headwind).toBeCloseTo(10, 5);
    expect(headOn.crosswind).toBeCloseTo(0, 5);

    const tailOn = windComponents(308, 10, 128); // vento vindo de trás
    expect(tailOn.headwind).toBeCloseTo(-10, 5);
    expect(tailOn.crosswind).toBeCloseTo(0, 5);
  });

  it('CA-ENR-6: cruzado puro pela direita e pela esquerda (θ = 90 e θ = -90)', () => {
    const right = windComponents(218, 10, 128); // 90° à direita do rumo da pista
    expect(right.headwind).toBeCloseTo(0, 5);
    expect(right.crosswind).toBeCloseTo(10, 5);
    expect(right.side).toBe('RIGHT');

    const left = windComponents(38, 10, 128); // 90° à esquerda
    expect(left.headwind).toBeCloseTo(0, 5);
    expect(left.crosswind).toBeCloseTo(10, 5);
    expect(left.side).toBe('LEFT');
  });

  it('CA-ENR-6: vento de cauda com componente cruzado (pista 33, mesmo vento de 100°)', () => {
    // RF-ENR-11 — headwind negativo é vento de cauda.
    const c = windComponents(100, 6, 308);
    expect(c.headwind).toBeLessThan(0);
    expect(c.crosswind).toBeGreaterThan(0);
  });

  it('RF-ENR-17: speedQualifier ABOVE (P99) propaga para o componente de pista', () => {
    const wind = parse('METAR SBKP 040200Z 100P99KT CAVOK 20/14 Q1016').wind!;
    const c = runwayComponentsFor(wind, SBKP_15, undefined);
    expect(c?.speedQualifier).toBe('ABOVE');
  });
});

describe('SDD-06 — runwayComponentsFor', () => {
  it('CA-ENR-2 / RF-ENR-14: VRB08KT em qualquer pista — indeterminate VRB e crosswind === 8', () => {
    const wind = parse('METAR SBKP 040200Z VRB08KT CAVOK 20/14 Q1016').wind!;
    for (const rwy of [SBKP_15, SBKP_33]) {
      const c = runwayComponentsFor(wind, rwy, undefined);
      expect(c?.indeterminate).toBe('VRB');
      expect(c?.crosswind).toBe(8);
    }
  });

  it('CA-ENR-3 / RF-ENR-15: 23018G29KT — proa/cruzado da média e da rajada são distintos', () => {
    const wind = parse('METAR SBKP 040200Z 23018G29KT CAVOK 20/14 Q1016').wind!;
    const c = runwayComponentsFor(wind, SBKP_15, undefined);
    expect(c?.gust).toBeDefined();
    expect(c?.gust?.crosswind).not.toBe(c?.crosswind);
    expect(c?.gust?.headwind).not.toBe(c?.headwind);
  });

  it('RF-ENR-16: dddVddd devolve a faixa de cruzado nos dois extremos', () => {
    const wind = parse('METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018').wind!;
    const c = runwayComponentsFor(wind, SBKP_15, undefined);
    expect(c?.variationRange).toBeDefined();
    expect(c!.variationRange!.minCrosswindKt).toBeLessThanOrEqual(c!.variationRange!.maxCrosswindKt);
  });

  it('RF-ENR-18: calmaria — todos os componentes são zero', () => {
    const wind = parse('METAR SBKP 040200Z 00000KT CAVOK 20/14 Q1016').wind!;
    const c = runwayComponentsFor(wind, SBKP_15, undefined);
    expect(c).toMatchObject({ headwind: 0, crosswind: 0 });
  });

  it('RF-ENR-13: pista MAGNETIC sem declinação não calcula (não inventa um valor errado)', () => {
    const wind = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016').wind!;
    const magnetic = { ident: '15', heading: 150, headingRef: 'MAGNETIC' as const };
    expect(runwayComponentsFor(wind, magnetic, undefined)).toBeUndefined();
  });

  it('RF-ENR-13: pista MAGNETIC com declinação converte e marca MAGNETIC_CONVERTED', () => {
    const wind = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016').wind!;
    const magnetic = { ident: '15', heading: 150, headingRef: 'MAGNETIC' as const };
    const c = runwayComponentsFor(wind, magnetic, -22); // declinação que traz 150 magnético para 128 verdadeiro
    expect(c?.runwayHeadingRef).toBe('MAGNETIC_CONVERTED');
    expect(c?.headwind).toBeCloseTo(windComponents(100, 6, 128).headwind, 1);
  });
});

describe('SDD-06 — enrich (derivações diretas)', () => {
  it('CA-ENR-4: BKN/// não produz teto', () => {
    const obs = parse('METAR RJTT 040230Z 08004KT 9999 BKN/// 26/22 Q1010');
    const e = enrich(obs, { now: NOW });
    expect(e.ceiling).toBeUndefined();
  });

  it('RF-ENR-1: teto é a camada BKN/OVC mais baixa com base conhecida', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT 9999 FEW010 BKN025 OVC040 20/14 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.ceiling).toMatchObject({ baseFt: 2500, fromVerticalVisibility: false });
  });

  it('RF-ENR-1: sem BKN/OVC, usa a visibilidade vertical', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT 0200 FG VV005 20/14 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.ceiling).toMatchObject({ baseFt: 500, fromVerticalVisibility: true });
  });

  it('RF-ENR-2 / RF-ENR-3: nuvem mais baixa e presença de convecção', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT 9999 FEW010 SCT018CB 20/14 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.lowestCloudFt).toBe(1000);
    expect(e.hasConvectiveCloud).toBe(true);
  });

  it('RF-ENR-4: visibilidade em milhas terrestres converte para metros', () => {
    const obs = parse('METAR KJFK 040151Z 21006KT 10SM FEW045 26/22 A2991');
    const e = enrich(obs, { now: NOW });
    expect(e.visibilityMeters).toBeCloseTo(16093.44, 1);
  });

  it('RF-ENR-5 / RF-ENR-6: spread e umidade relativa (Magnus, aproximada)', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT 9999 24/22 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.spreadC).toBe(2);
    expect(e.relativeHumidityPct).toBeGreaterThan(80);
    expect(e.relativeHumidityPct).toBeLessThan(95);
  });

  it('CA-ENR-5 / RNF-GEN-4: Q1016 produz inHg ~29,99 com convertedFrom hPa (rotulado como derivado)', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.pressure?.inHg).toBeCloseTo(29.99, 1);
    expect(e.pressure?.convertedFrom).toBe('hPa');
  });

  it('RF-ENR-7: A2991 (inHg) converte para hPa preservando a origem', () => {
    const obs = parse('METAR KJFK 040151Z 21006KT 10SM FEW045 26/22 A2991');
    const e = enrich(obs, { now: NOW });
    expect(e.pressure?.convertedFrom).toBe('inHg');
    expect(e.pressure?.hPa).toBeCloseTo(1012.7, 0);
  });

  it('RF-ENR-8 / RF-ENR-9: altitude-pressão e altitude-densidade exigem elevação do aeroporto', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 30/20 Q1016');
    const semElevacao = enrich(obs, { now: NOW });
    expect(semElevacao.pressureAltitudeFt).toBeUndefined();

    const comElevacao = enrich(obs, { now: NOW, airportElevationFt: 2170 });
    expect(comElevacao.pressureAltitudeFt).toBeCloseTo(2170 + 30 * (1013.25 - 1016), 0);
    expect(comElevacao.densityAltitudeFt).toBeGreaterThan(comElevacao.pressureAltitudeFt!);
  });

  it('RF-ENR-10: ageMinutes e stale (> 75 min)', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const fresh = enrich(obs, { now: new Date('2026-09-04T02:10:00Z') });
    expect(fresh.stale).toBe(false);
    expect(fresh.ageMinutes).toBeCloseTo(10, 0);

    const old = enrich(obs, { now: new Date('2026-09-04T04:00:00Z') });
    expect(old.stale).toBe(true);
  });

  it('RF-ENR-11: flightCategory VFR, MVFR, IFR e LIFR', () => {
    const vfr = enrich(parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016'), { now: NOW });
    expect(vfr.flightCategory).toBe('VFR');

    const mvfr = enrich(parse('METAR SBKP 040200Z 10006KT 6000 BKN020 20/14 Q1016'), { now: NOW });
    expect(mvfr.flightCategory).toBe('MVFR');

    const ifr = enrich(parse('METAR SBKP 040200Z 10006KT 3000 BKN007 20/14 Q1016'), { now: NOW });
    expect(ifr.flightCategory).toBe('IFR');

    const lifr = enrich(parse('METAR SBKP 040200Z 10006KT 0800 BKN002 20/14 Q1016'), { now: NOW });
    expect(lifr.flightCategory).toBe('LIFR');
  });

  it('RF-ENR-19: sem pistas, runwayComponents fica vazio', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const e = enrich(obs, { now: NOW });
    expect(e.runwayComponents).toEqual([]);
  });

  it('enrich junta os componentes das pistas informadas', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const e = enrich(obs, { now: NOW, runways: [SBKP_15, SBKP_33] });
    expect(e.runwayComponents.map((c) => c.runwayIdent)).toEqual(['15', '33']);
  });

  it('RF-ENR-20: os valores não são arredondados no modelo', () => {
    const obs = parse('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const e = enrich(obs, { now: NOW, runways: [SBKP_15] });
    const c = e.runwayComponents[0]!;
    expect(Number.isInteger(c.headwind! * 1000)).toBe(false); // tem casas decimais reais, não é arredondado
  });

  it('campos desconhecidos (///) não derivam valor', () => {
    const obs = parse('METAR SBKP 040200Z /////KT CAVOK 20/14 Q1016');
    expect(obs.wind?.direction).toEqual(UNKNOWN);
    const e = enrich(obs, { now: NOW, runways: [SBKP_15] });
    expect(e.runwayComponents).toEqual([]);
  });
});
