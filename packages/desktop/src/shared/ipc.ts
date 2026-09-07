/**
 * SDD-10 — contrato IPC, compartilhado por main, preload e renderer. `web` só pode importar
 * daqui (RNF-REP-1) — nunca de `core`, `airports`, `gateway` ou `viewmodel` diretamente.
 */

import type { ResolvedAirport } from '@metar/airports';
import type { Locale } from '@metar/core';
import type { Block, DecodedToken, RunwayPanel, Severity, ViewModelHighlight, WeatherViewModel } from '@metar/viewmodel';

// Reexportado de propósito: RNF-REP-1 proíbe `web` de importar `@metar/viewmodel` direto —
// só pode enxergar tipos através daqui. `Locale` vem do `core` (RNF-GEN-7): um único lugar
// define quais idiomas existem, senão main e renderer divergem sem ninguém perceber.
export type { Block, DecodedToken, Locale, RunwayPanel, Severity, ViewModelHighlight, WeatherViewModel, ResolvedAirport };

/** RF-IPC-6 — os únicos códigos de erro que atravessam o IPC. */
export type IpcErrorCode =
  | 'INVALID_ICAO'
  | 'AIRPORT_NOT_FOUND'
  | 'NO_REPORT_AVAILABLE'
  | 'ALL_PROVIDERS_UNAVAILABLE'
  | 'OFFLINE'
  /** RF-REL-22 — qualquer etapa da atualização assistida: rede, hash que não confere, disco. */
  | 'UPDATE_FAILED';

/** RF-IPC-5 — forma que atravessa o IPC; nunca uma exceção serializada com stack trace. */
export interface IpcErrorPayload {
  code: IpcErrorCode;
  message: string;
}

/**
 * Reconstituída pelo preload a partir de `IpcErrorPayload` — é o que o renderer pega no catch.
 * Sem parâmetro-propriedade: o Node do Electron carrega `main`/`preload` em modo
 * só-apagar-tipos, que não transforma essa sintaxe.
 */
export class IpcError extends Error {
  readonly code: IpcErrorCode;
  constructor(code: IpcErrorCode, message: string) {
    super(message);
    this.name = 'IpcError';
    this.code = code;
  }
}

export interface ReportMeta {
  provider: string;
  fromCache: boolean;
  ageMinutes: number;
  offline: boolean;
}

export interface Settings {
  language: Locale;
  theme: 'system' | 'light' | 'dark';
  redemetApiKey?: string;
  /** RF-HL-10 */
  crosswindHighlightKt: number;
  /** RF-UI-3 — último aeroporto e pista vistos, restaurados na abertura. */
  startupAirport?: string;
  startupRunway?: string;
}

export interface ProviderStatus {
  id: string;
  breakerOpen: boolean;
}

/** RF-REL-15 — versão publicada mais recente, quando mais nova que a instalada. */
export interface UpdateInfo {
  version: string;
  url: string;
}

export interface AppStatus {
  version: string;
  /** RF-PKG-11 — data do build, "desconhecida" fora de um pacote gerado por `build:desktop`. */
  buildDateUtc: string;
  online: boolean;
  providers: ProviderStatus[];
  airportIndexGeneratedAt: string;
  updateAvailable?: UpdateInfo;
}

export interface SearchAirportsResult {
  query: string;
  ambiguous: boolean;
  results: ResolvedAirport[];
}

export interface GetReportResult {
  viewModel: WeatherViewModel;
  meta: ReportMeta;
}

/** RF-IPC-2 / RF-IPC-3 — lista fechada; o preload expõe só isto em `window.metar`. */
export interface MetarBridge {
  searchAirports(q: string, limit?: number): Promise<SearchAirportsResult>;
  getReport(icao: string, runway?: string): Promise<GetReportResult>;
  getRawReport(icao: string): Promise<string>;
  getStatus(): Promise<AppStatus>;
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  /**
   * RF-REL-19 — baixa o instalador da versão nova, confere o hash e abre. **Sem argumento de
   * propósito:** o main usa a release que ele mesmo verificou, então o renderer não consegue pedir
   * o download de um endereço arbitrário.
   */
  downloadUpdate(): Promise<void>;
}

/** RF-IPC-2 — nomes de canal, únicos, usados por preload e main. */
export const IPC_CHANNELS = {
  searchAirports: 'airports:search',
  getReport: 'metar:get',
  getRawReport: 'metar:raw',
  getStatus: 'app:status',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  downloadUpdate: 'update:download',
} as const satisfies Record<keyof MetarBridge, string>;

export const DEFAULT_SETTINGS: Settings = {
  language: 'pt-BR',
  theme: 'system',
  crosswindHighlightKt: 15,
};
