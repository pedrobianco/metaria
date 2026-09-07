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
    message: (o, s) => s.visibilityReduced(Math.round(o.visibilityMeters!)),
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
    message: (o, s) =>
      o.visibilityMeters !== undefined && o.visibilityMeters < CFG.visibilidadeMuitoBaixaM.value
        ? s.visibilityVeryLow(Math.round(o.visibilityMeters))
        : s.visibilityVeryLowRvr,
    basis: 'ICA 3.2.8.14 / 3.2.7.1',
  },
  {
    id: 'RF-HL-3',
    severity: 'ATENCAO',
    category: 'TETO',
    icon: 'cloud',
    applies: (o) => o.ceiling !== undefined && o.ceiling.baseFt < CFG.tetoBaixoFt.value,
    message: (o, s) => s.lowCeiling(Math.round(o.ceiling!.baseFt)),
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
    message: (_o, s) => s.significantCloud,
    basis: CFG.nuvemSignificativaFt.basis,
  },
  {
    id: 'RF-HL-5',
    severity: 'DESTAQUE',
    category: 'CONVECCAO',
    icon: 'storm',
    applies: (o) => o.source.weather.some((g) => g.descriptor === 'TS'),
    message: (_o, s) => s.thunderstorm,
    basis: 'ICA 3.2.8.8',
  },
  {
    id: 'RF-HL-6',
    severity: 'ATENCAO',
    category: 'CONVECCAO',
    icon: 'cloud-storm',
    applies: (o) => o.hasConvectiveCloud,
    message: (_o, s) => s.convectiveCloud,
    basis: 'ICA 3.2.9.1.3.1',
  },
  {
    id: 'RF-HL-7',
    severity: 'ATENCAO',
    category: 'PRECIPITACAO',
    icon: 'rain',
    applies: (o) => o.source.weather.some((g) => g.intensity === 'HEAVY' && g.phenomena.some((p) => PRECIPITATION.has(p))),
    message: (_o, s) => s.heavyPrecipitation,
    basis: 'ICA 3.2.8.4',
  },
  {
    id: 'RF-HL-8',
    severity: 'DESTAQUE',
    category: 'PRECIPITACAO',
    icon: 'snowflake',
    applies: (o) => o.source.weather.some((g) => g.descriptor === 'FZ'),
    message: (_o, s) => s.freezing,
    basis: 'ICA 3.2.8.9',
  },
  {
    id: 'RF-HL-9',
    severity: 'ATENCAO',
    category: 'VENTO',
    icon: 'wind',
    applies: (o) => o.source.wind?.gust !== undefined,
    message: (o, s) => s.windGust(o.source.wind!.gust!),
    basis: 'ICA 3.2.5.5',
  },
  {
    id: 'RF-HL-10',
    severity: 'ATENCAO',
    category: 'PISTA',
    icon: 'wind-crosswind',
    applies: (o) => o.runwayComponents.some((c) => c.crosswind >= CFG.ventoCruzadoSignificativoKt.value),
    message: (_o, s) => s.crosswind,
    basis: CFG.ventoCruzadoSignificativoKt.basis,
  },
  {
    id: 'RF-HL-11',
    severity: 'ATENCAO',
    category: 'PISTA',
    icon: 'wind-tailwind',
    applies: (o) => o.runwayComponents.some((c) => c.headwind !== undefined && c.headwind < 0),
    message: (_o, s) => s.tailwind,
    basis: 'derivado (RF-ENR-11)',
  },
  {
    id: 'RF-HL-12',
    severity: 'DESTAQUE',
    category: 'VENTO',
    icon: 'wind-shear',
    applies: (o) => o.source.supplementary.windShear !== undefined,
    message: (_o, s) => s.windShear,
    basis: 'ICA 3.2.13.3',
  },
  {
    id: 'RF-HL-13',
    severity: 'ATENCAO',
    category: 'TETO',
    icon: 'eye-off',
    applies: (o) => o.source.verticalVisibilityFt !== undefined,
    message: (_o, s) => s.verticalVisibility,
    basis: 'ICA 3.2.9.2',
  },
  {
    id: 'RF-HL-15',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'clock',
    applies: (o) => o.stale,
    message: (o, s) => s.staleReport(Math.round(o.ageMinutes ?? 0)),
    basis: 'METAR é horário',
  },
  {
    id: 'RF-HL-16',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'robot',
    applies: (o) => o.source.modifiers.automated,
    message: (_o, s) => s.automated,
    basis: 'ICA 3.2.4',
  },
  {
    id: 'RF-HL-17',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'edit',
    applies: (o) => o.source.modifiers.corrected,
    message: (_o, s) => s.corrected,
    basis: 'ICA 3.2 NOTA 3',
  },
  {
    id: 'RF-HL-18',
    severity: 'INFO',
    category: 'INFORME',
    icon: 'question-mark',
    applies: (o) => hasUnknownField(o),
    message: (_o, s) => s.unknownFields,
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
  message: (_o, s) => s.combinedConditions,
  basis: 'composição',
};
