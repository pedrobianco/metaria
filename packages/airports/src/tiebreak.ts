/** SDD-08 (RF-APT-12) — desempate entre candidatos de mesma confiança. */

export type AirportType = 'large_airport' | 'medium_airport' | 'small_airport';

const TYPE_RANK: Record<AirportType, number> = { large_airport: 0, medium_airport: 1, small_airport: 2 };

export interface TiebreakCandidate {
  scheduledService: boolean;
  type: AirportType;
  icao: string;
}

export function compareAirportPriority(a: TiebreakCandidate, b: TiebreakCandidate): number {
  if (a.scheduledService !== b.scheduledService) return a.scheduledService ? -1 : 1;
  const typeDiff = TYPE_RANK[a.type] - TYPE_RANK[b.type];
  if (typeDiff !== 0) return typeDiff;
  return a.icao.localeCompare(b.icao);
}
