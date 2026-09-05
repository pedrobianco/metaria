/**
 * SDD-05 — Validação e diagnósticos.
 *
 * RNF-VAL-1: não corrige e não rejeita. METARs reais violam a norma; o
 * software informa, não conserta.
 */

import type { ParseContext } from './reader.ts';
import { warn } from './reader.ts';
import { isPresent, type Descriptor, type Phenomenon, type WeatherGroup } from './types.ts';

/** Tabela 4678, NOTAS 6, 7, 9, 10 e 11 — escopo de cada descritor. */
const DESCRIPTOR_SCOPE: Partial<Record<Descriptor, readonly Phenomenon[]>> = {
  MI: ['FG'],
  BC: ['FG'],
  PR: ['FG'],
  DR: ['DU', 'SA', 'SN'],
  BL: ['DU', 'SA', 'SN'],
  SH: ['RA', 'SN', 'GS', 'GR'],
  TS: ['RA', 'SN', 'GS', 'GR'],
  FZ: ['FG', 'DZ', 'RA'],
};

/** Tabela 4678, NOTA 12 — combinações admitidas com VC. */
const VC_SCOPE = new Set(['TS', 'DS', 'SS', 'FG', 'FC', 'SH', 'PO', 'BLDU', 'BLSA', 'BLSN', 'VA']);

/** ICA 3.2.8.4 — intensidade só nestes casos. */
const INTENSITY_ALLOWED = new Set<Phenomenon>([
  'DZ', 'RA', 'SN', 'SG', 'PL', 'GR', 'GS', 'UP', 'FC', 'SS', 'DS',
]);

const PRECIPITATION = new Set<Phenomenon>(['DZ', 'RA', 'SN', 'SG', 'IC', 'PL', 'GR', 'GS', 'UP']);

const LITHOMETEORS = new Set<Phenomenon>(['FU', 'HZ', 'DU', 'SA']);

function visibilityInMeters(ctx: ParseContext): number | undefined {
  const v = ctx.obs.visibility;
  if (v === undefined || !isPresent(v.value)) return undefined;
  return v.unit === 'SM' ? v.value * 1609.344 : v.value;
}

function validateWeatherGroup(ctx: ParseContext, g: WeatherGroup): void {
  if (g.unknown === true) return;

  // RF-VAL-2 a RF-VAL-6
  if (g.descriptor !== undefined) {
    const allowed = DESCRIPTOR_SCOPE[g.descriptor];
    if (allowed !== undefined && g.phenomena.length > 0) {
      const invalid = g.phenomena.filter((p) => !allowed.includes(p));
      if (invalid.length > 0) {
        warn(
          ctx,
          'W4678_DESCRIPTOR_SCOPE',
          `Descritor ${g.descriptor} não se combina com ${invalid.join(', ')} (Tabela 4678).`,
          g.raw,
        );
      }
    }
    // ICA 3.2.8.14 / Tabela 4678 NOTA 6 — MI/BC/PR exigem FG
    if (['MI', 'BC', 'PR'].includes(g.descriptor) && g.phenomena.length === 0) {
      warn(
        ctx,
        'W4678_DESCRIPTOR_SCOPE',
        `Descritor ${g.descriptor} deve acompanhar FG (Tabela 4678, NOTA 6).`,
        g.raw,
      );
    }
  }

  // RF-VAL-7
  if (g.proximity) {
    const combined = `${g.descriptor ?? ''}${g.phenomena.join('')}`;
    if (!VC_SCOPE.has(combined)) {
      warn(
        ctx,
        'W4678_VC_SCOPE',
        `VC não é admitido com ${combined} (Tabela 4678, NOTA 12).`,
        g.raw,
      );
    }
  }

  // RF-VAL-8
  if (g.intensity === 'LIGHT' || g.intensity === 'HEAVY') {
    const qualifies =
      g.phenomena.some((p) => INTENSITY_ALLOWED.has(p)) ||
      g.descriptor === 'SH' ||
      g.descriptor === 'TS';
    if (!qualifies) {
      warn(
        ctx,
        'W4678_INTENSITY_SCOPE',
        'Indicador de intensidade só se aplica a precipitação, tempestade de poeira/areia e nuvem funil (ICA 3.2.8.4).',
        g.raw,
      );
    }
  }
}

export function validate(ctx: ParseContext): void {
  const { obs } = ctx;

  for (const g of obs.weather) validateWeatherGroup(ctx, g);
  for (const g of obs.supplementary.recentWeather) validateWeatherGroup(ctx, g);

  const vis = visibilityInMeters(ctx);
  const phenomena = new Set(obs.weather.flatMap((g) => g.phenomena));
  const plainFog = obs.weather.some(
    (g) => g.phenomena.includes('FG') && g.descriptor === undefined && !g.proximity,
  );

  // RF-VAL-9
  if (plainFog && vis !== undefined && vis >= 1000) {
    warn(ctx, 'W_VIS_FG', 'FG exige visibilidade abaixo de 1.000 m (ICA 3.2.8.14).');
  }
  // RF-VAL-10
  if (phenomena.has('BR') && vis !== undefined && (vis < 1000 || vis > 5000)) {
    warn(ctx, 'W_VIS_BR', 'BR exige visibilidade entre 1.000 m e 5.000 m (ICA 3.2.8.13).');
  }
  // RF-VAL-11
  if (vis !== undefined && vis > 5000 && [...phenomena].some((p) => LITHOMETEORS.has(p))) {
    warn(
      ctx,
      'W_VIS_LITHO',
      'FU, HZ, DU e SA exigem visibilidade de até 5.000 m (ICA 3.2.8.12).',
    );
  }
  // RF-VAL-12
  if (obs.rvr.length > 0 && vis !== undefined && vis >= 2000) {
    warn(ctx, 'W_RVR_CONTEXT', 'RVR é informado quando a visibilidade é inferior a 2.000 m (ICA 3.2.7.1).');
  }
  // RF-VAL-13
  if (obs.cavok && (obs.clouds.length > 0 || obs.weather.length > 0 || obs.rvr.length > 0)) {
    warn(
      ctx,
      'W_CAVOK_CONFLICT',
      'CAVOK substitui visibilidade, RVR, tempo presente e nuvens (ICA 3.2.10).',
    );
  }
  // RF-VAL-14
  if (isPresent(obs.temperatureC) && isPresent(obs.dewPointC) && obs.dewPointC > obs.temperatureC) {
    warn(ctx, 'W_DEWPOINT_ABOVE_TEMP', 'Ponto de orvalho acima da temperatura do ar.');
  }
  // RF-VAL-15
  const bases = obs.clouds.map((l) => l.baseFt).filter(isPresent);
  for (let i = 1; i < bases.length; i += 1) {
    const prev = bases[i - 1];
    const cur = bases[i];
    if (prev !== undefined && cur !== undefined && cur < prev) {
      warn(ctx, 'W_CLOUD_ORDER', 'Camadas de nuvem fora de ordem crescente (ICA 3.2.9.1.4).');
      break;
    }
  }
  // RF-VAL-16
  const rvrValues = obs.rvr.map((r) => r.value).filter(isPresent);
  for (let i = 1; i < rvrValues.length; i += 1) {
    const prev = rvrValues[i - 1];
    const cur = rvrValues[i];
    if (prev !== undefined && cur !== undefined && cur < prev) {
      warn(ctx, 'W_RVR_ORDER', 'Grupos de RVR fora de ordem crescente (ICA 3.2.7.2).');
      break;
    }
  }
  // RF-VAL-17
  const wind = obs.wind;
  if (wind !== undefined && wind.gust !== undefined && isPresent(wind.speed)) {
    if (wind.gust - wind.speed < 10 && wind.unit === 'KT') {
      warn(ctx, 'W_GUST_THRESHOLD', 'Rajada informada sem exceder a média em 10 kt (ICA 3.2.5.5).');
    }
  }
  // RF-VAL-18
  if (wind?.variation !== undefined && isPresent(wind.speed) && wind.unit === 'KT' && wind.speed < 3) {
    warn(
      ctx,
      'W_WIND_VARIATION_CONTEXT',
      'Grupo de direção variável exige velocidade média de 3 kt ou mais (ICA 3.2.5.3).',
    );
  }
  // RF-VAL-19
  const p = obs.pressure;
  if (p !== undefined && isPresent(p.value)) {
    const hPa = p.unit === 'inHg' ? p.value * 33.8639 : p.value;
    if (hPa < 850 || hPa > 1100) {
      warn(ctx, 'W_QNH_RANGE', 'QNH fora da faixa plausível (850–1100 hPa).', p.asCoded);
    }
  }
  // RF-VAL-20
  const v = obs.visibility;
  if (v !== undefined && v.unit === 'M' && v.source === 'PARSED' && isPresent(v.value)) {
    const value = v.value;
    const onScale =
      (value <= 800 && value % 50 === 0) ||
      (value <= 5000 && value % 100 === 0) ||
      (value <= 9000 && value % 1000 === 0) ||
      value === 10000;
    if (!onScale) {
      warn(ctx, 'W_VIS_SCALE', 'Visibilidade fora da escala normativa (ICA 3.2.6.3).');
    }
  }

  // RF-VAL-23
  ctx.diagnostics.strictModeWouldFail =
    ctx.diagnostics.unrecognized.length > 0 || ctx.diagnostics.warnings.length > 0;
}

/** Precipitação presente no informe — usado pelas regras de destaque (SDD-07). */
export function hasPrecipitation(groups: readonly WeatherGroup[]): boolean {
  return groups.some((g) => g.phenomena.some((p) => PRECIPITATION.has(p)));
}
