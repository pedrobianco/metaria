/**
 * SDD-11 / RNF-GEN-7 — a tabela de tradução é código: uma entrada que esqueça de interpolar o
 * número ("Visibilidade reduzida (m)") ou devolva vazio passa despercebida até alguém trocar de
 * idioma e ver a tela torta. Aqui todo idioma é exercitado por inteiro.
 */

import { LOCALES, enrich, evaluateHighlights, parseMetar, type Locale } from '@metar/core';
import { describe, expect, it } from 'vitest';
import { buildViewModel } from '../src/index.ts';
import { viewModelStringsFor } from '../src/strings.ts';

const NOW = new Date('2026-09-06T03:00:00Z');
const AIRPORT = { icao: 'SBKP', name: 'Viracopos International Airport', city: 'Campinas', country: 'BR' };
const RUNWAYS = [
  { ident: '15', heading: 128, headingRef: 'TRUE' as const },
  { ident: '33', heading: 308, headingRef: 'TRUE' as const },
];

/** Um informe que passa pelo maior número possível de caminhos da tabela de uma vez. */
const RICH = 'METAR SBKP 060300Z 15015G25KT 120V180 0800 0400NW R15/0600U +TSRA VCFG BKN012CB OVC040 24/22 Q1013 WS ALL RWY W15/S2 R15/SNOCLO TEMPO FM0400 TL0600 3000 +TSRA BKN008';

function vmIn(locale: Locale, raw = RICH) {
  const obs = parseMetar(raw, { now: NOW });
  const enriched = enrich(obs, { now: NOW, runways: RUNWAYS, airportElevationFt: 2170 });
  return buildViewModel(obs, enriched, evaluateHighlights(enriched, { locale }), AIRPORT, { locale });
}

describe('SDD-11 — tabela de tradução do ViewModel (RNF-GEN-7)', () => {
  it('todo idioma monta o informe completo sem texto vazio', () => {
    for (const locale of LOCALES) {
      const vm = vmIn(locale);
      expect(vm.blocks.length, locale).toBeGreaterThan(5);
      for (const b of vm.blocks) {
        expect(b.title.trim().length, `${locale} / ${b.id} título`).toBeGreaterThan(0);
        if ('primary' in b) expect(b.primary.trim().length, `${locale} / ${b.id}`).toBeGreaterThan(0);
        if ('items' in b) for (const i of b.items) expect(i.trim().length, `${locale} / ${b.id}`).toBeGreaterThan(0);
        if ('layers' in b) for (const l of b.layers) expect(l.trim().length, `${locale} / ${b.id}`).toBeGreaterThan(0);
      }
      for (const d of vm.decoded) expect(d.explanation.trim().length, `${locale} / ${d.token}`).toBeGreaterThan(0);
      expect(vm.runway?.components.length, locale).toBe(2);
      for (const c of vm.runway!.components) {
        expect(c.gustLine?.trim().length ?? 1, `${locale} / rajada ${c.ident}`).toBeGreaterThan(0);
      }
    }
  });

  it('as funções com número interpolam o valor — não devolvem o texto sem o dado', () => {
    for (const locale of LOCALES) {
      const s = viewModelStringsFor(locale);
      expect(s.cloudBaseAt(1200), locale).toContain('1200');
      expect(s.gustOf(25, 'kt'), locale).toContain('25');
      expect(s.varyingBetween(120, 180), locale).toMatch(/120.*180/);
      expect(s.convertedMeters(9999), locale).toContain('9999');
      expect(s.minimumVisibility(400, 'NW'), locale).toMatch(/400.*NW/);
      expect(s.dewPoint(22), locale).toContain('22');
      expect(s.convertedInHg('29.91'), locale).toContain('29.91');
      expect(s.convertedHPa(1013), locale).toContain('1013');
      expect(s.windShearRunways('15, 33'), locale).toContain('15, 33');
      expect(s.seaTemperature('15°C'), locale).toContain('15°C');
      expect(s.runwayClosedSnow('15'), locale).toContain('15');
      expect(s.runwayStateReported('33'), locale).toContain('33');
      expect(s.trendFrom('0400'), locale).toContain('0400');
      expect(s.trendUntil('0600'), locale).toContain('0600');
      expect(s.trendAt('0500'), locale).toContain('0500');
      expect(s.observedApproximate(6, '03', '00'), locale).toMatch(/6.*03.*00/);
      expect(s.ageMinutes(18), locale).toContain('18');
      expect(s.ageMinutes(1), locale).toContain('1');
      expect(s.variationLine(6, 9), locale).toMatch(/6.*9/);
      expect(s.gustLine('x', 23, 9, 'y'), locale).toMatch(/23.*9/);
      expect(s.tokens.station('SBKP'), locale).toContain('SBKP');
      expect(s.tokens.observedAt('06', '03', '00'), locale).toMatch(/06.*03.*00/);
    }
  });

  it('nenhuma entrada fixa da tabela está vazia, em nenhum idioma', () => {
    for (const locale of LOCALES) {
      const s = viewModelStringsFor(locale);
      const fixed = [
        ...Object.values(s.blockTitles), ...Object.values(s.descriptors), ...Object.values(s.phenomena),
        ...Object.values(s.cloudAmount), s.intensity.LIGHT, s.intensity.HEAVY,
        s.unidentifiedWeather, s.vicinity, s.cloudBaseUnknown, s.cumulonimbus, s.toweringCumulus,
        s.windNotReported, s.calm, s.windDirectionUnknown, s.windVariable, s.windSpeedUnknown,
        s.visibilityUnknown, s.visibilityNotReported, s.noDirectionalVariation,
        s.ceilingFromVerticalVisibility, s.humidityApproximate, s.windShearAllRunways,
        s.seaTemperatureUnknown, s.nosig, s.observedAtUnknown, s.ageUnknown, s.ageJustNow,
        s.headwindLabel.proa, s.headwindLabel.cauda, s.sideLeft, s.sideRight,
        s.tokenUnrecognized, ...Object.values(s.tokens).filter((v): v is string => typeof v === 'string'),
        ...s.attribution, s.disclaimer,
      ];
      for (const value of fixed) expect(value.trim().length, `${locale}: entrada vazia`).toBeGreaterThan(0);
      expect(s.intensity.MODERATE).toBe(''); // moderado não leva rótulo — é o caso base
    }
  });

  it('informes de borda (calmaria, campos desconhecidos, truncado) também saem traduzidos', () => {
    for (const locale of LOCALES) {
      const calm = vmIn(locale, 'METAR SBKP 060300Z 00000KT CAVOK 24/22 Q1013');
      expect(calm.blocks.find((b) => b.id === 'WIND')).toBeDefined();

      const unknown = vmIn(locale, 'METAR SBKP 060300Z /////KT //// //////CB ///// Q////');
      for (const b of unknown.blocks) if ('primary' in b) expect(b.primary.trim().length, locale).toBeGreaterThan(0);

      const truncated = vmIn(locale, 'METAR SBKP');
      expect(truncated.header.observedLabel.trim().length, locale).toBeGreaterThan(0);
      expect(truncated.header.ageLabel.trim().length, locale).toBeGreaterThan(0);
    }
  });

  it('idioma inválido cai no padrão em vez de quebrar', () => {
    expect(viewModelStringsFor('klingon' as Locale).blockTitles.wind).toBe('Vento');
  });
});
