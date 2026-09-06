/** SDD-06 — enrichment: NormalizedObservation → EnrichedObservation. Puro (RNF-GEN-1). */

import { isPresent } from '../types.ts';
import type { NormalizedObservation } from '../types.ts';
import {
  deriveAge,
  deriveCeiling,
  deriveDensityAltitudeFt,
  deriveFlightCategory,
  deriveHasConvectiveCloud,
  deriveLowestCloudFt,
  derivePressure,
  derivePressureAltitudeFt,
  deriveRelativeHumidityPct,
  deriveSpreadC,
  deriveVisibilityMeters,
} from './derive.ts';
import type { EnrichContext, EnrichedObservation } from './types.ts';
import { runwayComponentsFor } from './wind.ts';

export * from './types.ts';
export { windComponents, runwayComponentsFor } from './wind.ts';
export * from './derive.ts';

export function enrich(obs: NormalizedObservation, ctx: EnrichContext): EnrichedObservation {
  const ceiling = deriveCeiling(obs.clouds, obs.verticalVisibilityFt);
  const lowestCloudFt = deriveLowestCloudFt(obs.clouds);
  const visibilityMeters = deriveVisibilityMeters(obs.visibility);
  const spreadC = deriveSpreadC(obs.temperatureC, obs.dewPointC);
  const relativeHumidityPct = deriveRelativeHumidityPct(obs.temperatureC, obs.dewPointC);
  const pressure = derivePressure(obs.pressure);
  const pressureAltitudeFt = derivePressureAltitudeFt(ctx.airportElevationFt, pressure?.hPa);
  const oatC = isPresent(obs.temperatureC) ? obs.temperatureC : undefined;
  const densityAltitudeFt = deriveDensityAltitudeFt(pressureAltitudeFt, oatC);
  const { ageMinutes, stale } = deriveAge(obs.observedAt?.resolvedUtc, ctx.now);
  const flightCategory = deriveFlightCategory(ceiling?.baseFt, visibilityMeters);

  // RF-ENR-19 — sem dados de pista, a lista fica vazia; a interface oferece entrada manual.
  const wind = obs.wind;
  const runwayComponents =
    wind === undefined || ctx.runways === undefined
      ? []
      : ctx.runways
          .map((runway) => runwayComponentsFor(wind, runway, ctx.magneticDeclinationDeg))
          .filter((c): c is NonNullable<typeof c> => c !== undefined);

  return {
    source: obs,
    ...(ceiling !== undefined ? { ceiling } : {}),
    ...(lowestCloudFt !== undefined ? { lowestCloudFt } : {}),
    hasConvectiveCloud: deriveHasConvectiveCloud(obs.clouds),
    ...(visibilityMeters !== undefined ? { visibilityMeters } : {}),
    ...(spreadC !== undefined ? { spreadC } : {}),
    ...(relativeHumidityPct !== undefined ? { relativeHumidityPct } : {}),
    ...(pressure !== undefined ? { pressure } : {}),
    ...(pressureAltitudeFt !== undefined ? { pressureAltitudeFt } : {}),
    ...(densityAltitudeFt !== undefined ? { densityAltitudeFt } : {}),
    ...(ageMinutes !== undefined ? { ageMinutes } : {}),
    stale,
    ...(flightCategory !== undefined ? { flightCategory } : {}),
    runwayComponents,
  };
}
