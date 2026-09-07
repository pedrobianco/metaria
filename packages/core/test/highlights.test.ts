/** SDD-07 — motor de regras de destaque. */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { enrich } from '../src/enrich/index.ts';
import { HIGHLIGHT_CONFIG, allRules, evaluateHighlights } from '../src/highlights/index.ts';
import { LOCALES, type Locale } from '../src/i18n.ts';
import { parseMetar } from '../src/parse.ts';

const NOW = new Date('2026-09-04T03:00:00Z');
const SBKP_15 = { ident: '15', heading: 128, headingRef: 'TRUE' as const };

function highlightsFor(raw: string, opts: { now?: Date; runways?: typeof SBKP_15[]; locale?: Locale } = {}) {
  const obs = parseMetar(raw, { now: opts.now ?? NOW });
  const enriched = enrich(obs, { now: opts.now ?? NOW, ...(opts.runways !== undefined ? { runways: opts.runways } : {}) });
  return evaluateHighlights(enriched, opts.locale !== undefined ? { locale: opts.locale } : {});
}

/** RNF-GEN-6 vale em todo idioma — de nada adianta proibir "seguro" e deixar passar "safe". */
const FORBIDDEN_TERMS: Record<Locale, readonly string[]> = {
  'pt-BR': ['seguro', 'inseguro', 'pode pousar', 'não pouse', 'permitido', 'proibido'],
  'pt-PT': ['seguro', 'inseguro', 'pode aterrar', 'não aterre', 'permitido', 'proibido'],
  en: ['safe', 'unsafe', 'can land', 'do not land', 'allowed', 'forbidden', 'prohibited'],
  es: ['seguro', 'inseguro', 'puede aterrizar', 'no aterrice', 'permitido', 'prohibido'],
};

describe('SDD-07 — catálogo de mensagens (CA-HL-1, RNF-HL-2)', () => {
  it('CA-HL-1 / RNF-GEN-6: nenhuma mensagem do catálogo afirma aptidão operacional', () => {
    // Um METAR por regra, cobrindo as 18 regras diretas + a composta (RF-HL-14), e só lendo o
    // texto que `evaluateHighlights` de fato produziu — nunca chamando `message()` para uma regra
    // cujo `applies()` deu falso, o que exigiria dados que aquela regra nunca prometeu ter.
    const metars: { raw: string; runways?: typeof SBKP_15[] }[] = [
      { raw: 'METAR SBKP 040200Z 10006KT 4000 20/14 Q1016' }, // RF-HL-1
      { raw: 'METAR SBKP 040200Z 10006KT 0500 FG 20/14 Q1016' }, // RF-HL-2
      { raw: 'METAR SBKP 040200Z 10006KT 9999 BKN012 20/14 Q1016' }, // RF-HL-3
      { raw: 'METAR SBKP 040200Z 10006KT 9999 SCT030CB 20/14 Q1016' }, // RF-HL-4, RF-HL-6
      { raw: 'METAR SBKP 040200Z 10006KT 9999 TS 20/14 Q1016' }, // RF-HL-5
      { raw: 'METAR SBKP 040200Z 10006KT 3000 +RA 20/14 Q1016' }, // RF-HL-7
      { raw: 'METAR SBKP 040200Z 10006KT 0500 FZFG M02/M05 Q1016' }, // RF-HL-8
      { raw: 'METAR SBKP 040200Z 15015G25KT CAVOK 20/14 Q1016' }, // RF-HL-9
      { raw: 'METAR SBKP 040200Z 21815KT CAVOK 20/14 Q1016', runways: [SBKP_15] }, // RF-HL-10
      { raw: 'METAR SBKP 040200Z 30810KT CAVOK 20/14 Q1016', runways: [SBKP_15] }, // RF-HL-11
      { raw: 'METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016 WS ALL RWY' }, // RF-HL-12
      { raw: 'METAR SBKP 040200Z 10006KT 0200 FG VV003 20/14 Q1016' }, // RF-HL-13
      { raw: 'METAR SBKP AUTO 040200Z 10006KT CAVOK 20/14 Q1016' }, // RF-HL-16
      { raw: 'METAR COR SBKP 040200Z 10006KT CAVOK 20/14 Q1016' }, // RF-HL-17
      { raw: 'METAR SBKP 040200Z /////KT CAVOK 20/14 Q1016' }, // RF-HL-18
      { raw: 'METAR SBKP 040200Z 10006KT 9999 +TSRA BKN008 20/14 Q1016' }, // RF-HL-14 (composta)
    ];

    for (const locale of LOCALES) {
      const allTexts = metars
        .flatMap(({ raw, runways }) => highlightsFor(raw, { locale, ...(runways !== undefined ? { runways } : {}) }))
        .map((h) => h.text)
        .concat(highlightsFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { locale, now: new Date('2026-09-04T04:00:00Z') }).map((h) => h.text)) // RF-HL-15
        .join(' ')
        .toLowerCase();

      expect(allTexts.length, `idioma ${locale} produziu texto`).toBeGreaterThan(0);
      for (const term of FORBIDDEN_TERMS[locale]) {
        expect(allTexts, `idioma ${locale}`).not.toContain(term);
      }
    }
  });

  it('RNF-GEN-7: o texto do destaque sai no idioma pedido, não sempre em pt-BR', () => {
    const raw = 'METAR SBKP 040200Z 15015G25KT CAVOK 20/14 Q1016'; // RF-HL-9, com número no texto
    const textFor = (locale: Locale) => highlightsFor(raw, { locale }).find((h) => h.id === 'RF-HL-9')?.text ?? '';

    expect(textFor('pt-BR')).toBe('Rajada de vento (até 25 kt).');
    expect(textFor('en')).toBe('Wind gust (up to 25 kt).');
    expect(textFor('es')).toBe('Racha de viento (hasta 25 kt).');
    expect(new Set(LOCALES.map(textFor)).size).toBeGreaterThan(1);
  });

  it('RNF-GEN-7: idioma desconhecido não quebra — o motor cai no padrão', () => {
    const hs = highlightsFor('METAR SBKP 040200Z 15015G25KT CAVOK 20/14 Q1016', { locale: 'tlh' as Locale });
    expect(hs.find((h) => h.id === 'RF-HL-9')?.text).toBe('Rajada de vento (até 25 kt).');
  });

  it('RF-HL-21: limiares configuráveis têm valor padrão e justificativa', () => {
    for (const threshold of Object.values(HIGHLIGHT_CONFIG)) {
      expect(typeof threshold.value).toBe('number');
      expect(threshold.basis.length).toBeGreaterThan(0);
    }
  });

  /**
   * Guarda estrutural: o texto embutido na regra foi exatamente o que deixou o app metade em
   * português. Se voltar, este teste acusa antes de virar tela torta.
   */
  it('RNF-HL-3: nenhuma regra embute o texto — toda `message` sai da tabela do idioma', () => {
    const rulesPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/highlights/rules.ts');
    const source = readFileSync(rulesPath, 'utf8');
    const messageBodies = source
      .split(/\bmessage:/)
      .slice(1)
      .map((chunk) => chunk.split(/\bbasis:/)[0] ?? '');

    expect(messageBodies.length).toBe(allRules().length);
    for (const body of messageBodies) {
      expect(body, `message sem tabela de idioma: ${body.trim().slice(0, 60)}`).toContain('s.');
      expect(body, `message com texto embutido: ${body.trim().slice(0, 60)}`).not.toMatch(/['"`]/);
    }
  });

  it('RNF-HL-1: toda regra declara a base normativa ou de convenção', () => {
    for (const rule of allRules()) {
      expect(rule.basis.length).toBeGreaterThan(0);
    }
  });

  it('RF-HL-20: todo destaque tem ícone e texto', () => {
    const hs = highlightsFor('METAR SBKP 040200Z 15015G25KT 3000 -RA BKN012 20/14 Q1016');
    for (const h of hs) {
      expect(h.icon.length).toBeGreaterThan(0);
      expect(h.text.length).toBeGreaterThan(0);
    }
  });
});

describe('SDD-07 — regras individuais (CA-HL-3: positivo e negativo)', () => {
  const ids = (raw: string) => highlightsFor(raw).map((h) => h.id);

  it('RF-HL-1: visibilidade reduzida', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 4000 20/14 Q1016')).toContain('RF-HL-1');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-1');
  });

  it('RF-HL-2: visibilidade muito baixa ou RVR presente', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 0500 FG 20/14 Q1016')).toContain('RF-HL-2');
    expect(ids('METAR SBKP 040200Z 10006KT 0800 R15/0800 FG 20/14 Q1016')).toContain('RF-HL-2');
    expect(ids('METAR SBKP 040200Z 10006KT 9999 20/14 Q1016')).not.toContain('RF-HL-2');
  });

  it('RF-HL-3: teto baixo', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 9999 BKN012 20/14 Q1016')).toContain('RF-HL-3');
    expect(ids('METAR SBKP 040200Z 10006KT 9999 BKN030 20/14 Q1016')).not.toContain('RF-HL-3');
  });

  it('RF-HL-4: nuvem de significado operacional', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 9999 SCT030CB 20/14 Q1016')).toContain('RF-HL-4');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-4');
  });

  it('RF-HL-5: trovoada', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 9999 TS 20/14 Q1016')).toContain('RF-HL-5');
    expect(ids('METAR SBKP 040200Z 10006KT 9999 VCTS 20/14 Q1016')).toContain('RF-HL-5');
    expect(ids('METAR SBKP 040200Z 10006KT 9999 -RA 20/14 Q1016')).not.toContain('RF-HL-5');
  });

  it('RF-HL-6: convecção (CB/TCU)', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 9999 BKN025TCU 20/14 Q1016')).toContain('RF-HL-6');
    expect(ids('METAR SBKP 040200Z 10006KT 9999 BKN025 20/14 Q1016')).not.toContain('RF-HL-6');
  });

  it('RF-HL-7: precipitação forte', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 3000 +RA 20/14 Q1016')).toContain('RF-HL-7');
    expect(ids('METAR SBKP 040200Z 10006KT 3000 -RA 20/14 Q1016')).not.toContain('RF-HL-7');
  });

  it('RF-HL-8: congelante', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 0500 FZFG M02/M05 Q1016')).toContain('RF-HL-8');
    expect(ids('METAR SBKP 040200Z 10006KT 0500 FG M02/M05 Q1016')).not.toContain('RF-HL-8');
  });

  it('RF-HL-9: rajada', () => {
    expect(ids('METAR SBKP 040200Z 15015G25KT CAVOK 20/14 Q1016')).toContain('RF-HL-9');
    expect(ids('METAR SBKP 040200Z 15015KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-9');
  });

  it('RF-HL-10: vento cruzado significativo em alguma pista', () => {
    const cruzado = highlightsFor('METAR SBKP 040200Z 21815KT CAVOK 20/14 Q1016', { runways: [SBKP_15] });
    expect(cruzado.map((h) => h.id)).toContain('RF-HL-10');
    const alinhado = highlightsFor('METAR SBKP 040200Z 12806KT CAVOK 20/14 Q1016', { runways: [SBKP_15] });
    expect(alinhado.map((h) => h.id)).not.toContain('RF-HL-10');
  });

  it('RF-HL-11: vento de cauda em alguma pista', () => {
    const cauda = highlightsFor('METAR SBKP 040200Z 30810KT CAVOK 20/14 Q1016', { runways: [SBKP_15] });
    expect(cauda.map((h) => h.id)).toContain('RF-HL-11');
    const proa = highlightsFor('METAR SBKP 040200Z 12810KT CAVOK 20/14 Q1016', { runways: [SBKP_15] });
    expect(proa.map((h) => h.id)).not.toContain('RF-HL-11');
  });

  it('RF-HL-12: cortante', () => {
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016 WS ALL RWY')).toContain('RF-HL-12');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-12');
  });

  it('RF-HL-13: visibilidade vertical', () => {
    expect(ids('METAR SBKP 040200Z 10006KT 0200 FG VV003 20/14 Q1016')).toContain('RF-HL-13');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-13');
  });

  it('RF-HL-15: informe antigo', () => {
    const old = highlightsFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { now: new Date('2026-09-04T04:00:00Z') });
    expect(old.map((h) => h.id)).toContain('RF-HL-15');
    const fresh = highlightsFor('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016', { now: new Date('2026-09-04T02:10:00Z') });
    expect(fresh.map((h) => h.id)).not.toContain('RF-HL-15');
  });

  it('RF-HL-16: informe automático', () => {
    expect(ids('METAR SBKP AUTO 040200Z 10006KT CAVOK 20/14 Q1016')).toContain('RF-HL-16');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-16');
  });

  it('RF-HL-17: informe corrigido', () => {
    expect(ids('METAR COR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).toContain('RF-HL-17');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-17');
  });

  it('RF-HL-18: dados incompletos (campo desconhecido)', () => {
    expect(ids('METAR SBKP 040200Z /////KT CAVOK 20/14 Q1016')).toContain('RF-HL-18');
    expect(ids('METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016')).not.toContain('RF-HL-18');
  });
});

describe('SDD-07 — composição e ordenação', () => {
  it('CA-HL-2: +TSRA com teto de 800 ft dispara teto baixo, trovoada e precipitação forte — e por composição, condições combinadas', () => {
    const found = ids('METAR SBKP 040200Z 10006KT 9999 +TSRA BKN008 20/14 Q1016');
    expect(found).toContain('RF-HL-3');
    expect(found).toContain('RF-HL-5');
    expect(found).toContain('RF-HL-7');
    expect(found).toContain('RF-HL-14');
    expect(found).not.toContain('RF-HL-2'); // visibilidade não é o gatilho aqui

    function ids(raw: string) {
      return highlightsFor(raw).map((h) => h.id);
    }
  });

  it('RF-HL-19: ordena por severidade — DESTAQUE antes de ATENCAO antes de INFO', () => {
    const hs = highlightsFor('METAR SBKP AUTO 040200Z 10006KT 9999 TS 4000 20/14 Q1016');
    const severities = hs.map((h) => h.severity);
    const order = { DESTAQUE: 0, ATENCAO: 1, INFO: 2 } as const;
    for (let i = 1; i < severities.length; i += 1) {
      expect(order[severities[i]!]).toBeGreaterThanOrEqual(order[severities[i - 1]!]);
    }
  });

  it('RF-HL-14: menos de duas ATENCAO não combina', () => {
    const hs = highlightsFor('METAR SBKP 040200Z 10006KT 4000 20/14 Q1016'); // só RF-HL-1
    expect(hs.map((h) => h.id)).not.toContain('RF-HL-14');
  });
});
