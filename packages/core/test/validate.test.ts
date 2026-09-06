/** SDD-05 — validação e diagnósticos. */

import { describe, expect, it } from 'vitest';
import { parseMetar } from '../src/parse.ts';
import { parseWeatherToken } from '../src/readers/weather.ts';
import { hasPrecipitation } from '../src/validate.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const parse = (raw: string) => parseMetar(raw, { now: NOW });
const codes = (raw: string) => parse(raw).diagnostics.warnings.map((w) => w.code);

const HEAD = 'METAR SBKP 040200Z';

describe('SDD-05 — Tabela 4678', () => {
  it('CA-VAL-1 / RF-VAL-6 / RF-VAL-22: FZSN viola o escopo de FZ mas o grupo continua parseado', () => {
    const o = parse(`${HEAD} 10006KT 3000 FZSN M02/M05 Q1016`);
    expect(o.diagnostics.warnings.map((w) => w.code)).toContain('W4678_DESCRIPTOR_SCOPE');
    expect(o.weather[0]).toMatchObject({ descriptor: 'FZ', phenomena: ['SN'] });
  });

  it('RF-VAL-1: a gramática do leitor já impede mais de um descritor por grupo', () => {
    // W4678_MULTI_DESCRIPTOR nunca dispara porque WeatherGroup só tem um
    // campo `descriptor`, e o regex do leitor só casa um — um token com
    // dois descritores colados (ex.: SH + FZ) não é um w'w' válido e cai
    // em unrecognized, nunca vira um grupo com descritor duplo.
    expect(parseWeatherToken('SHFZRA')).toBeUndefined();
    expect(parseWeatherToken('MIBCFG')).toBeUndefined();
    const o = parse(`${HEAD} 10006KT 3000 SHFZRA 20/14 Q1016`);
    expect(o.weather).toHaveLength(0);
    expect(o.diagnostics.unrecognized.map((u) => u.token)).toContain('SHFZRA');
  });

  it('RF-VAL-2: MI, BC e PR exigem FG', () => {
    expect(codes(`${HEAD} 10006KT 3000 MIRA 20/14 Q1016`)).toContain('W4678_DESCRIPTOR_SCOPE');
    expect(codes(`${HEAD} 10006KT 0500 MIFG 20/14 Q1016`)).not.toContain(
      'W4678_DESCRIPTOR_SCOPE',
    );
  });

  it('RF-VAL-3: DR e BL só com DU, SA e SN', () => {
    expect(codes(`${HEAD} 10006KT 3000 BLRA 20/14 Q1016`)).toContain('W4678_DESCRIPTOR_SCOPE');
    expect(codes(`${HEAD} 10006KT 3000 BLSN M02/M05 Q1016`)).not.toContain(
      'W4678_DESCRIPTOR_SCOPE',
    );
  });

  it('RF-VAL-4 / RF-VAL-5: escopo de SH e TS', () => {
    expect(codes(`${HEAD} 10006KT 3000 SHFG 20/14 Q1016`)).toContain('W4678_DESCRIPTOR_SCOPE');
    expect(codes(`${HEAD} 10006KT 3000 TSRA 20/14 Q1016`)).not.toContain(
      'W4678_DESCRIPTOR_SCOPE',
    );
  });

  it('RF-VAL-7: VC só com a lista da NOTA 12', () => {
    expect(codes(`${HEAD} 10006KT 9999 VCRA 20/14 Q1016`)).toContain('W4678_VC_SCOPE');
    expect(codes(`${HEAD} 10006KT 9999 VCTS 20/14 Q1016`)).not.toContain('W4678_VC_SCOPE');
    expect(codes(`${HEAD} 10006KT 9999 VCBLSN M02/M05 Q1016`)).not.toContain('W4678_VC_SCOPE');
  });

  it('RF-VAL-8: intensidade só onde a norma admite', () => {
    expect(codes(`${HEAD} 10006KT 3000 +BR 20/14 Q1016`)).toContain('W4678_INTENSITY_SCOPE');
    expect(codes(`${HEAD} 10006KT 3000 +RA 20/14 Q1016`)).not.toContain('W4678_INTENSITY_SCOPE');
    expect(codes(`${HEAD} 10006KT 3000 +DS 20/14 Q1016`)).not.toContain('W4678_INTENSITY_SCOPE');
  });
});

describe('SDD-05 — coerência entre grupos', () => {
  it('RF-VAL-9: FG exige visibilidade abaixo de 1.000 m', () => {
    expect(codes(`${HEAD} 10006KT 5000 FG 20/14 Q1016`)).toContain('W_VIS_FG');
    expect(codes(`${HEAD} 10006KT 0500 FG 20/14 Q1016`)).not.toContain('W_VIS_FG');
  });

  it('RF-VAL-10: BR exige visibilidade entre 1.000 e 5.000 m', () => {
    expect(codes(`${HEAD} 10006KT 9999 BR 20/14 Q1016`)).toContain('W_VIS_BR');
    expect(codes(`${HEAD} 10006KT 3000 BR 20/14 Q1016`)).not.toContain('W_VIS_BR');
  });

  it('RF-VAL-11: litometeoros exigem visibilidade de até 5.000 m', () => {
    expect(codes(`${HEAD} 10006KT 9999 HZ 20/14 Q1016`)).toContain('W_VIS_LITHO');
    expect(codes(`${HEAD} 10006KT 4000 HZ 20/14 Q1016`)).not.toContain('W_VIS_LITHO');
  });

  it('RF-VAL-12: RVR pressupõe visibilidade abaixo de 2.000 m', () => {
    expect(codes(`${HEAD} 10006KT 9999 R15/0800N 20/14 Q1016`)).toContain('W_RVR_CONTEXT');
  });

  it('CA-VAL-2 / RF-VAL-13 / RNF-VAL-1: CAVOK com nuvens é contradição, e ambos ficam no modelo', () => {
    const o = parse(`${HEAD} 10006KT CAVOK BKN020 20/14 Q1016`);
    expect(o.diagnostics.warnings.map((w) => w.code)).toContain('W_CAVOK_CONFLICT');
    expect(o.cavok).toBe(true);
    expect(o.clouds).toHaveLength(1);
  });

  it('RF-VAL-13: CAVOK também contradiz tempo presente e RVR, e nenhum dos dois é descartado', () => {
    const weather = parse(`${HEAD} 10006KT CAVOK -RA 20/14 Q1016`);
    expect(weather.diagnostics.warnings.map((w) => w.code)).toContain('W_CAVOK_CONFLICT');
    expect(weather.weather).toHaveLength(1);

    const rvr = parse(`${HEAD} 10006KT CAVOK R15/0800 20/14 Q1016`);
    expect(rvr.diagnostics.warnings.map((w) => w.code)).toContain('W_CAVOK_CONFLICT');
    expect(rvr.rvr).toHaveLength(1);
  });

  it('RF-VAL-14: orvalho acima da temperatura', () => {
    expect(codes(`${HEAD} 10006KT 9999 14/20 Q1016`)).toContain('W_DEWPOINT_ABOVE_TEMP');
  });

  it('RF-VAL-15: camadas fora de ordem crescente', () => {
    expect(codes(`${HEAD} 10006KT 9999 BKN080 SCT025 20/14 Q1016`)).toContain('W_CLOUD_ORDER');
    expect(codes(`${HEAD} 10006KT 9999 SCT025 BKN080 20/14 Q1016`)).not.toContain('W_CLOUD_ORDER');
  });

  it('RF-VAL-16: RVR fora de ordem crescente', () => {
    expect(codes(`${HEAD} 10006KT 0500 R15/0800 R33/0400 FG 20/14 Q1016`)).toContain(
      'W_RVR_ORDER',
    );
  });

  it('RF-VAL-17: rajada que não excede a média em 10 kt', () => {
    expect(codes(`${HEAD} 10006G12KT 9999 20/14 Q1016`)).toContain('W_GUST_THRESHOLD');
    expect(codes(`${HEAD} 10006G20KT 9999 20/14 Q1016`)).not.toContain('W_GUST_THRESHOLD');
  });

  it('RF-VAL-18: variação de direção com vento fraco', () => {
    expect(codes(`${HEAD} 10002KT 090V130 9999 20/14 Q1016`)).toContain(
      'W_WIND_VARIATION_CONTEXT',
    );
    expect(codes(`${HEAD} 10007KT 090V130 9999 20/14 Q1016`)).not.toContain(
      'W_WIND_VARIATION_CONTEXT',
    );
  });

  it('RF-VAL-19: QNH implausível', () => {
    expect(codes(`${HEAD} 10006KT CAVOK 20/14 Q0500`)).toContain('W_QNH_RANGE');
    expect(codes(`${HEAD} 10006KT CAVOK 20/14 Q1016`)).not.toContain('W_QNH_RANGE');
  });

  it('RF-VAL-20: visibilidade fora da escala normativa', () => {
    expect(codes(`${HEAD} 10006KT 0775 FG 20/14 Q1016`)).toContain('W_VIS_SCALE');
    expect(codes(`${HEAD} 10006KT 0750 FG 20/14 Q1016`)).not.toContain('W_VIS_SCALE');
  });

  it('RF-VAL-23: strictModeWouldFail acompanha diagnósticos', () => {
    expect(parse(`${HEAD} 10006KT CAVOK 20/14 Q1016`).diagnostics.strictModeWouldFail).toBe(false);
    expect(parse(`${HEAD} 10006KT 9999 BR 20/14 Q1016`).diagnostics.strictModeWouldFail).toBe(true);
  });

  it('RF-VAL-21: todo aviso tem código e mensagem em português', () => {
    const o = parse(`${HEAD} 10006KT 9999 BR 20/14 Q1016`);
    for (const w of o.diagnostics.warnings) {
      expect(w.code).toMatch(/^W/);
      expect(w.message.length).toBeGreaterThan(10);
    }
  });

  it('RF-RDR-4: data fora da faixa vira aviso, não falha', () => {
    expect(codes('METAR SBKP 409900Z 10006KT CAVOK 20/14 Q1016')).toContain('W_DATETIME_RANGE');
  });

  it('detecta precipitação para as regras de destaque (SDD-07)', () => {
    expect(hasPrecipitation(parse(`${HEAD} 10006KT 3000 -RA 20/14 Q1016`).weather)).toBe(true);
    expect(hasPrecipitation(parse(`${HEAD} 10006KT 3000 BR 20/14 Q1016`).weather)).toBe(false);
  });
});
