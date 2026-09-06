/** SDD-08 — modelo do diretório de aeroportos. */

export interface ResolvedAirport {
  icao: string;
  iata?: string;
  name: string;
  city?: string;
  country: string;
  lat: number;
  lon: number;
  elevationFt?: number;
  /** 0..1 */
  confidence: number;
  matchedOn: 'icao' | 'iata' | 'name' | 'municipality' | 'keywords' | 'fuzzy';
}

export interface Runway {
  /** "15" */
  ident: string;
  heading: number;
  headingRef: 'TRUE' | 'MAGNETIC';
  lengthFt?: number;
  widthFt?: number;
  surface?: string;
  closed: boolean;
}

export interface ResolveOptions {
  country?: string;
  limit?: number;
}
