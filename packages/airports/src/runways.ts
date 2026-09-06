/** SDD-08 — pistas de um aeroporto (usado pelo enrichment, SDD-06 / RF-ENR-13). */

import { loadIndex } from './index-data.ts';
import type { Runway } from './types.ts';

export function runwaysOf(icao: string): Runway[] {
  const index = loadIndex();
  const icaoUpper = icao.toUpperCase();
  const airport = index.airports.find((a) => a.icao === icaoUpper);
  return airport?.runways ?? [];
}
