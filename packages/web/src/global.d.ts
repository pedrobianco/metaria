import type { MetarBridge } from '@metar/desktop/shared';

declare global {
  interface Window {
    metar: MetarBridge;
  }
}
