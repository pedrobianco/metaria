/** SDD-06 §Derivações diretas — RF-ENR-1..11. */

import { isPresent } from '../types.ts';
import type { CloudLayer, NormalizedObservation, Pressure } from '../types.ts';
import type { Ceiling, EnrichedPressure, FlightCategory } from './types.ts';

const SM_TO_M = 1609.344;
const INHG_PER_HPA = 1 / 33.8639;
const STALE_AFTER_MINUTES = 75;

/** RF-ENR-1 — base da camada BKN/OVC mais baixa com altura conhecida; senão, visibilidade vertical. */
export function deriveCeiling(clouds: readonly CloudLayer[], verticalVisibilityFt: NormalizedObservation['verticalVisibilityFt']): Ceiling | undefined {
  const known = clouds
    .filter((l) => (l.amount === 'BKN' || l.amount === 'OVC') && isPresent(l.baseFt))
    .map((l) => l.baseFt as number);
  if (known.length > 0) {
    return { baseFt: Math.min(...known), fromVerticalVisibility: false };
  }
  if (isPresent(verticalVisibilityFt)) {
    return { baseFt: verticalVisibilityFt, fromVerticalVisibility: true };
  }
  return undefined;
}

/** RF-ENR-2 */
export function deriveLowestCloudFt(clouds: readonly CloudLayer[]): number | undefined {
  const known = clouds.map((l) => l.baseFt).filter(isPresent);
  return known.length > 0 ? Math.min(...known) : undefined;
}

/** RF-ENR-3 */
export function deriveHasConvectiveCloud(clouds: readonly CloudLayer[]): boolean {
  return clouds.some((l) => l.type === 'CB' || l.type === 'TCU');
}

/** RF-ENR-4 — SM → m; 1 SM = 1609,344 m. */
export function deriveVisibilityMeters(visibility: NormalizedObservation['visibility']): number | undefined {
  if (visibility === undefined || !isPresent(visibility.value)) return undefined;
  return visibility.unit === 'SM' ? visibility.value * SM_TO_M : visibility.value;
}

/** RF-ENR-5 */
export function deriveSpreadC(temperatureC: NormalizedObservation['temperatureC'], dewPointC: NormalizedObservation['dewPointC']): number | undefined {
  if (!isPresent(temperatureC) || !isPresent(dewPointC)) return undefined;
  return temperatureC - dewPointC;
}

function saturationVaporPressure(tC: number): number {
  return 6.112 * Math.exp((17.67 * tC) / (tC + 243.5));
}

/** RF-ENR-6 — fórmula de Magnus. Rotulada como aproximada: T e Td chegam arredondados ao grau. */
export function deriveRelativeHumidityPct(temperatureC: NormalizedObservation['temperatureC'], dewPointC: NormalizedObservation['dewPointC']): number | undefined {
  if (!isPresent(temperatureC) || !isPresent(dewPointC)) return undefined;
  const es = saturationVaporPressure(temperatureC);
  const e = saturationVaporPressure(dewPointC);
  return (100 * e) / es;
}

/** RF-ENR-7 — ambos preenchidos; 1 inHg = 33,8639 hPa. */
export function derivePressure(pressure: Pressure | undefined): EnrichedPressure | undefined {
  if (pressure === undefined || !isPresent(pressure.value)) return undefined;
  if (pressure.unit === 'hPa') {
    return { hPa: pressure.value, inHg: pressure.value * INHG_PER_HPA, convertedFrom: 'hPa' };
  }
  return { hPa: pressure.value / INHG_PER_HPA, inHg: pressure.value, convertedFrom: 'inHg' };
}

/** RF-ENR-8 — exige elevação do aeroporto. */
export function derivePressureAltitudeFt(elevationFt: number | undefined, qnhHpa: number | undefined): number | undefined {
  if (elevationFt === undefined || qnhHpa === undefined) return undefined;
  return elevationFt + 30 * (1013.25 - qnhHpa);
}

/** RF-ENR-9 */
export function deriveDensityAltitudeFt(pressureAltitudeFt: number | undefined, oatC: number | undefined): number | undefined {
  if (pressureAltitudeFt === undefined || oatC === undefined) return undefined;
  const isa = 15 - 2 * (pressureAltitudeFt / 1000);
  return pressureAltitudeFt + 120 * (oatC - isa);
}

/** RF-ENR-10 */
export function deriveAge(resolvedUtc: string | undefined, now: Date): { ageMinutes?: number; stale: boolean } {
  if (resolvedUtc === undefined) return { stale: false };
  const ageMinutes = (now.getTime() - new Date(resolvedUtc).getTime()) / 60_000;
  return { ageMinutes, stale: ageMinutes > STALE_AFTER_MINUTES };
}

function worse(a: FlightCategory, b: FlightCategory): FlightCategory {
  const rank: Record<FlightCategory, number> = { LIFR: 0, IFR: 1, MVFR: 2, VFR: 3 };
  return rank[a] <= rank[b] ? a : b;
}

/** RF-ENR-11 — classificação FAA/AWC (não é a OACI); pior caso entre teto e visibilidade prevalece. */
export function deriveFlightCategory(ceilingFt: number | undefined, visibilityMeters: number | undefined): FlightCategory | undefined {
  if (ceilingFt === undefined && visibilityMeters === undefined) return undefined;

  let category: FlightCategory = 'VFR';
  if (ceilingFt !== undefined) {
    if (ceilingFt < 500) category = worse(category, 'LIFR');
    else if (ceilingFt < 1000) category = worse(category, 'IFR');
    else if (ceilingFt <= 3000) category = worse(category, 'MVFR');
  }
  if (visibilityMeters !== undefined) {
    const sm = visibilityMeters / SM_TO_M;
    if (sm < 1) category = worse(category, 'LIFR');
    else if (sm < 3) category = worse(category, 'IFR');
    else if (sm <= 5) category = worse(category, 'MVFR');
  }
  return category;
}
