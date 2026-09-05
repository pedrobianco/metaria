/** SDD-03 §Ordem canônica dos leitores. A ordem é significativa (RF-ENG-3). */

import type { GroupReader } from '../reader.ts';
import { pressureReader, temperatureReader } from './atmosphere.ts';
import { cloudReader, noCloudReader, verticalVisibilityReader } from './clouds.ts';
import {
  autoReader,
  dateTimeReader,
  modifierReader,
  nilReader,
  reportTypeReader,
  stationReader,
} from './header.ts';
import { remarksReader } from './remarks.ts';
import { rvrReader } from './rvr.ts';
import { runwayStateReader, seaReader, windShearReader } from './supplementary.ts';
import { trendReader } from './trend.ts';
import { cavokReader, minimumVisibilityReader, visibilityReader } from './visibility.ts';
import { recentWeatherReader, weatherReader } from './weather.ts';
import { windReader, windVariationReader } from './wind.ts';

export const CANONICAL_READERS: readonly GroupReader[] = [
  // cabeçalho
  reportTypeReader,
  modifierReader,
  stationReader,
  dateTimeReader,
  nilReader,
  autoReader,
  // corpo
  windReader,
  windVariationReader,
  cavokReader,
  visibilityReader,
  minimumVisibilityReader,
  rvrReader,
  weatherReader,
  cloudReader,
  verticalVisibilityReader,
  noCloudReader,
  temperatureReader,
  pressureReader,
  // informações suplementares
  recentWeatherReader,
  windShearReader,
  seaReader,
  runwayStateReader,
  // tendência e remarks
  trendReader,
  remarksReader,
];

export * from './atmosphere.ts';
export * from './clouds.ts';
export * from './header.ts';
export * from './remarks.ts';
export * from './rvr.ts';
export * from './supplementary.ts';
export * from './trend.ts';
export * from './visibility.ts';
export * from './weather.ts';
export * from './wind.ts';
