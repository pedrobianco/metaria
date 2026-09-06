/** @metar/airports — diretório e resolver de aeroportos (SDD-08). */

export * from './types.ts';
export * from './resolve.ts';
export * from './runways.ts';
export { loadIndex, setIndexPath } from './index-data.ts';
export { compareAirportPriority, type AirportType } from './tiebreak.ts';
export { normalizeQuery } from './normalize.ts';
export { trigramSimilarity } from './trigram.ts';
