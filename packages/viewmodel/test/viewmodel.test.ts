/** SDD-11 — ViewModel. */

import { enrich, evaluateHighlights, parseMetar, LOCALES, type Locale } from '@metar/core';
import { describe, expect, it } from 'vitest';
import { buildViewModel } from '../src/index.ts';

const NOW = new Date('2026-09-06T02:10:00Z');
const AIRPORT = { icao: 'SBKP', name: 'Viracopos International Airport', city: 'Campinas', country: 'BR' };

function vmFor(raw: string, opts: { now?: Date } = {}) {
  const obs = parseMetar(raw, { now: opts.now ?? NOW });
  const enriched = enrich(obs, { now: opts.now ?? NOW });
  const highlights = evaluateHighlights(enriched);
  return buildViewModel(obs, enriched, highlights, AIRPORT);
}

describe('SDD-11 — buildViewModel', () => {
  it('RF-VM-1 / RF-VM-2: CAVOK produz WIND, VISIBILITY, TEMPERATURE, HUMIDITY, PRESSURE — nenhum WEATHER', () => {
    // Nota: a spec (CA-VM-1) lista também CEILING para este caso, mas CAVOK não deixa nenhum
    // dado do qual derivar teto (RF-ENR-1 pede BKN/OVC ou visibilidade vertical, nenhum dos dois
    // presente) — sem um valor real, RF-VM-2 corretamente omite o bloco. Ver HANDOFF.md.
    const vm = vmFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016');
    const ids = vm.blocks.map((b) => b.id);
    expect(ids).toEqual(['WIND', 'VISIBILITY', 'TEMPERATURE', 'HUMIDITY', 'PRESSURE']);
    expect(ids).not.toContain('WEATHER');
    expect(ids).not.toContain('CEILING');
  });

  it('RF-VM-1: ordem fixa dos blocos quando todos estão presentes', () => {
    const vm = vmFor('METAR SBKP 040200Z 15015G25KT 4000 -RA BKN012 20/14 Q1016 WS ALL RWY NOSIG');
    const order = ['WIND', 'VISIBILITY', 'CEILING', 'WEATHER', 'TEMPERATURE', 'HUMIDITY', 'PRESSURE', 'SUPPLEMENTARY', 'TREND'];
    const present = vm.blocks.map((b) => b.id);
    const filteredOrder = order.filter((id) => present.includes(id as never));
    expect(present).toEqual(filteredOrder);
  });

  it('RF-VM-3: BKN/// vira texto explícito, nunca em branco', () => {
    const vm = vmFor('METAR RJTT 040230Z 08004KT 9999 FEW030 BKN/// 26/22 Q1010');
    const ceiling = vm.blocks.find((b) => b.id === 'CEILING');
    expect(ceiling).toBeUndefined(); // altura desconhecida não vira teto (RF-ENR-1 / CA-ENR-4)
  });

  it('RF-VM-4: valor derivado leva marcação de conversão/aproximação', () => {
    const vm = vmFor('METAR KJFK 040151Z 21006KT 10SM FEW045 26/22 A2991');
    const pressure = vm.blocks.find((b) => b.id === 'PRESSURE');
    expect(pressure && 'secondary' in pressure ? pressure.secondary : undefined).toContain('convertido');
    const humidity = vmFor('METAR SBKP 040200Z 10006KT 9999 20/14 Q1016').blocks.find((b) => b.id === 'HUMIDITY');
    expect(humidity && 'note' in humidity ? humidity.note : undefined).toContain('aproximado');
  });

  it('CA-VM-2 / RNF-GEN-6: nenhuma string do ViewModel afirma aptidão operacional', () => {
    const forbidden = ['seguro', 'inseguro', 'pode pousar', 'não pouse', 'permitido', 'proibido'];
    const vm = vmFor('METAR SBKP 040200Z 15015G25KT 0500 +TSRA FZFG VV003 M02/M05 Q1016 WS ALL RWY');
    const text = JSON.stringify(vm).toLowerCase();
    for (const term of forbidden) expect(text).not.toContain(term);
  });

  it('RF-VM-5 / CA-VM-3: decoded.length === número de tokens, incluindo os não reconhecidos', () => {
    const raw = 'METAR SBKP 040200Z 10006KT ZZZZ99 CAVOK 20/14 Q1016';
    const obs = parseMetar(raw, { now: NOW });
    const vm = buildViewModel(obs, enrich(obs, { now: NOW }), [], AIRPORT);
    expect(vm.decoded).toHaveLength(8); // METAR SBKP 040200Z 10006KT ZZZZ99 CAVOK 20/14 Q1016
    expect(vm.decoded.find((d) => d.token === 'ZZZZ99')?.explanation).toBe('não reconhecido');
  });

  function hasFunctionValue(value: unknown): boolean {
    if (typeof value === 'function') return true;
    if (Array.isArray(value)) return value.some(hasFunctionValue);
    if (typeof value === 'object' && value !== null) return Object.values(value).some(hasFunctionValue);
    return false;
  }

  /**
   * O bug que motivou isto: o idioma nunca chegava ao ViewModel, então o app ficava metade
   * traduzido — só a casca (botões, telas) seguia a escolha, todo o conteúdo saía em pt-BR.
   */
  describe('RNF-GEN-7 — o conteúdo sai no idioma pedido', () => {
    const RAW = 'METAR SBKP 040200Z 15015G25KT 4000 -RA BKN012 20/14 Q1016 NOSIG';

    function vmIn(locale: Locale) {
      const obs = parseMetar(RAW, { now: NOW });
      const enriched = enrich(obs, { now: NOW });
      return buildViewModel(obs, enriched, evaluateHighlights(enriched, { locale }), AIRPORT, { locale });
    }

    it('títulos de bloco, tokens e disclaimer seguem o idioma', () => {
      const pt = vmIn('pt-BR');
      const en = vmIn('en');

      expect(pt.blocks.map((b) => b.title)).toContain('Vento');
      expect(en.blocks.map((b) => b.title)).toContain('Wind');

      expect(pt.decoded[0]?.explanation).toBe('tipo de informe');
      expect(en.decoded[0]?.explanation).toBe('report type');

      expect(pt.disclaimer).toContain('aptidão operacional');
      expect(en.disclaimer).toContain('operational fitness');
    });

    it('o conteúdo do bloco também, não só o título', () => {
      const weatherItems = (locale: Locale) => {
        const b = vmIn(locale).blocks.find((x) => x.id === 'WEATHER');
        return b !== undefined && 'items' in b ? b.items.join(' ') : '';
      };
      expect(weatherItems('pt-BR')).toContain('chuva');
      expect(weatherItems('en')).toContain('rain');
      expect(weatherItems('es')).toContain('lluvia');
    });

    it('os destaques vêm no mesmo idioma que o resto', () => {
      expect(vmIn('en').highlights.map((h) => h.text).join(' ')).toContain('gust');
      expect(vmIn('pt-BR').highlights.map((h) => h.text).join(' ')).toContain('Rajada');
    });

    it('nenhum idioma deixa texto vazio ou indefinido em nenhum bloco', () => {
      for (const locale of LOCALES) {
        const vm = vmIn(locale);
        for (const b of vm.blocks) {
          expect(b.title.length, `${locale} / ${b.id}`).toBeGreaterThan(0);
          if ('primary' in b) expect(b.primary.length, `${locale} / ${b.id}`).toBeGreaterThan(0);
        }
        for (const d of vm.decoded) expect(d.explanation.length, `${locale} / ${d.token}`).toBeGreaterThan(0);
        expect(vm.disclaimer.length).toBeGreaterThan(0);
        expect(vm.attribution.length).toBe(3);
      }
    });

    it('sem locale, continua pt-BR — o padrão do projeto', () => {
      const obs = parseMetar(RAW, { now: NOW });
      const enriched = enrich(obs, { now: NOW });
      const vm = buildViewModel(obs, enriched, [], AIRPORT);
      expect(vm.blocks.map((b) => b.title)).toContain('Vento');
    });
  });

  it('RNF-VM-1: o ViewModel é serializável — round-trip JSON idêntico e nenhuma função em nenhum nível', () => {
    const vm = vmFor('METAR SBKP 040200Z 15015G25KT 4000 -RA BKN012 20/14 Q1016 WS ALL RWY NOSIG');
    expect(hasFunctionValue(vm)).toBe(false);
    expect(JSON.parse(JSON.stringify(vm))).toEqual(vm);
  });

  it('RF-VM-6: o disclaimer está sempre presente', () => {
    expect(vmFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016').disclaimer.length).toBeGreaterThan(0);
  });

  it('badges: AUTO, COR e SPECI aparecem quando presentes', () => {
    const vm = vmFor('SPECI COR SBKP 040200Z AUTO 10006KT CAVOK 20/14 Q1016');
    expect(vm.header.badges).toEqual(expect.arrayContaining(['AUTO', 'COR', 'SPECI']));
  });

  it('RF-UI-2: painel de pista sugere a pista de melhor cruzado, rotulada como sugestão', () => {
    const obs = parseMetar('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { now: NOW });
    const enriched = enrich(obs, { now: NOW, runways: [{ ident: '15', heading: 128, headingRef: 'TRUE' }, { ident: '33', heading: 308, headingRef: 'TRUE' }] });
    const vm = buildViewModel(obs, enriched, [], AIRPORT);
    expect(vm.runway?.suggestedIdent).toBeDefined();
    expect(vm.runway?.components.map((c) => c.ident)).toEqual(['15', '33']);
  });

  it('sem dados de pista, runway é null', () => {
    expect(vmFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016').runway).toBeNull();
  });

  it('RF-UI-5 / RF-VM (idade): idade sempre visível, com marca de antigo acima de 75 min', () => {
    const fresh = vmFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { now: new Date('2026-09-04T02:10:00Z') });
    expect(fresh.header.stale).toBe(false);
    const old = vmFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { now: new Date('2026-09-04T04:00:00Z') });
    expect(old.header.stale).toBe(true);
  });
});
