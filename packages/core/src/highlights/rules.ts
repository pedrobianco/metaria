/** SDD-07 — catálogo de regras de destaque v1 (RF-HL-1..13, 15..18). Declarativo, tabela de dados. */

import { isPresent, isUnknown, type Phenomenon } from '../types.ts';
import type { EnrichedObservation } from '../enrich/types.ts';
import { HIGHLIGHT_CONFIG as CFG } from './config.ts';
import type { HighlightRule } from './types.ts';

const PRECIPITATION = new Set<Phenomenon>(['DZ', 'RA', 'SN', 'SG', 'IC', 'PL', 'GR', 'GS', 'UP']);

function hasUnknownField(o: EnrichedObservation): boolean {
  const s = o.source;
  const maybes: unknown[] = [
    s.wind?.direction,
    s.wind?.speed,
    s.visibility?.value,
    s.temperatureC,
    s.dewPointC,
    s.pressure?.value,
    s.verticalVisibilityFt,
    ...s.clouds.map((c) => c.baseFt),
    ...s.rvr.map((r) => r.value),
  ];
  return maybes.some(isUnknown);
}

export const RULES: readonly HighlightRule[] = [
  {
    id: 'RF-HL-1',
    severity: 'ATENCAO',
    category: 'VISIBILIDADE',
    icon: 'visibility',
    applies: (o) => o.visibilityMeters !== undefined && o.visibilityMeters < CFG.visibilidadeReduzidaM.value,
    message: (o) => `Visibilidade reduzida (${Math.round(o.visibilityMeters!)} m).`,
    basis: CFG.visibilidadeReduzidaM.basis,
  },
  {
    id: 'RF-HL-2',
    severity: 'DESTAQUE',
    category: 'VISIBILIDADE',
    icon: 'visibility-off',
    applies: (o) =>
      (o.visibilityMeters !== undefined && o.visibilityMeters < CFG.visibilidadeMuitoBaixaM.value) ||
      o.source.rvr.length > 0,
    message: (o) =>
      o.visibilityMeters !== undefined && o.visibilityMeters < CFG.visibilidadeMuitoBaixaM.value
        ? `Visibilidade muito baixa (${Math.round(o.visibilityMeters)} m).`
        : 'Visibilidade muito baixa — alcance visual de pista informado.',
    basis: 'ICA 3.2.8.14 / 3.2.7.1',
  },
  {
    id: 'RF-HL-3',
    severity: 'ATENCAO',
    category: 'TETO',
    icon: 'cloud',
    applies: (o) => o.ceiling !== undefined && o.ceiling.baseFt < CFG.tetoBaixoFt.value,
    message: (o) => `Teto baixo (${Math.round(o.ceiling!.baseFt)} ft).`,
    basis: CFG.tetoBaixoFt.basis,
  },
  {
    id: 'RF-HL-4',
    severity: 'INFO',
    category: 'CONVECCAO',
    icon: 'cloud-info',
    applies: (o) =>
      o.source.clouds.some(
        (l) => (isPresent(l.baseFt) && l.baseFt < CFG.nuvemSignificativaFt.value) || l.type === 'CB' || l.type === 'TCU',
      ),
    message: () => 'Nuvem de significado operacional relatada.',
    basis: CFG.nuvemSignificativaFt.basis,
  },
  {
    id: 'RF-HL-5',
    severity: 'DESTAQUE',
    category: 'CONVECCAO',
    icon: 'storm',
    applies: (o) => o.source.weather.some((g) => g.descriptor === 'TS'),
    message: () => 'Trovoada relatada.',
    basis: 'ICA 3.2.8.8',
  },
  {
    id: 'RF-HL-6',
    severity: 'ATENCAO',
    category: 'CONVECCAO',
    icon: 'cloud-storm',
    applies: (o) => o.hasConvectiveCloud,
    message: () => 'Nuvem convectiva (CB ou TCU) relatada.',
    basis: 'ICA 3.2.9.1.3.1',
  },
  {
    id: 'RF-HL-7',
    severity: 'ATENCAO',
    category: 'PRECIPITACAO',
    icon: 'rain',
    applies: (o) => o.source.weather.some((g) => g.intensity === 'HEAVY' && g.phenomena.some((p) => PRECIPITATION.has(p))),
    message: () => 'Precipitação forte relatada.',
    basis: 'ICA 3.2.8.4',
  },
  {
    id: 'RF-HL-8',
    severity: 'DESTAQUE',
    category: 'PRECIPITACAO',
    icon: 'snowflake',
    applies: (o) => o.source.weather.some((g) => g.descriptor === 'FZ'),
    message: () => 'Precipitação ou nevoeiro congelante relatado.',
    basis: 'ICA 3.2.8.9',
  },
  {
    id: 'RF-HL-9',
    severity: 'ATENCAO',
    category: 'VENTO',
    icon: 'wind',
    applies: (o) => o.source.wind?.gust !== undefined,
    message: (o) => `Rajada de vento (até ${o.source.wind!.gust} kt).`,
    basis: 'ICA 3.2.5.5',
  },
  {
    id: 'RF-HL-10',
    severity: 'ATENCAO',
    category: 'PISTA',
    icon: 'wind-crosswind',
    applies: (o) => o.runwayComponents.some((c) => c.crosswind >= CFG.ventoCruzadoSignificativoKt.value),
    message: () => 'Componente de vento cruzado significativo em ao menos uma pista.',
    basis: CFG.ventoCruzadoSignificativoKt.basis,
  },
  {
    id: 'RF-HL-11',
    severity: 'ATENCAO',
    category: 'PISTA',
    icon: 'wind-tailwind',
    applies: (o) => o.runwayComponents.some((c) => c.headwind !== undefined && c.headwind < 0),
    message: () => 'Componente de vento de cauda em ao menos uma pista.',
    basis: 'derivado (RF-ENR-11)',
  },
  {
    id: 'RF-HL-12',
    severity: 'DESTAQUE',
    category: 'VENTO',
    icon: 'wind-shear',
    applies: (o) => o.source.supplementary.windShear !== undefined,
    message: () => 'Cortante do vento relatada.',
    basis: 'ICA 3.2.13.3',
  },
  {
    id: 'RF-HL-13',
    severity: 'ATENCAO',
    category: 'TETO',
    icon: 'eye-off',
    applies: (o) => o.source.verticalVisibilityFt !== undefined,
    message: () => 'Visibilidade vertical relatada (teto indeterminável).',
    basis: 'ICA 3.2.9.2',
  },
  {
    id: 'RF-HL-15',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'clock',
    applies: (o) => o.stale,
    message: (o) => `Informe com ${Math.round(o.ageMinutes ?? 0)} min — o METAR é horário.`,
    basis: 'METAR é horário',
  },
  {
    id: 'RF-HL-16',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'robot',
    applies: (o) => o.source.modifiers.automated,
    message: () => 'Informe gerado por estação automática.',
    basis: 'ICA 3.2.4',
  },
  {
    id: 'RF-HL-17',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'edit',
    applies: (o) => o.source.modifiers.corrected,
    message: () => 'Informe corrigido.',
    basis: 'ICA 3.2 NOTA 3',
  },
  {
    id: 'RF-HL-18',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'question-mark',
    applies: (o) => hasUnknownField(o),
    message: () => 'Um ou mais campos do informe estão indeterminados no sensor.',
    basis: 'ICA 3.2.4',
  },
];

/** RF-HL-14 — não entra em `RULES`: sua condição depende do resultado das outras regras. */
export const COMBINED_CONDITIONS_RULE: HighlightRule = {
  id: 'RF-HL-14',
  severity: 'DESTAQUE',
  category: 'INFORME',
  icon: 'alert-triangle',
  applies: () => false, // avaliada à parte pelo motor (evaluateHighlights), nunca por si só
  message: () => 'Condições combinadas — vários pontos de atenção ao mesmo tempo.',
  basis: 'composição',
};
