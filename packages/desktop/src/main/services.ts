/**
 * SDD-10 — os 6 handlers, como funções puras (sem `electron`) para poderem ser testadas em
 * Vitest. `main/index.ts` só liga cada uma a um canal `ipcMain.handle`.
 */

import { resolveAirport, runwaysOf, isAmbiguous, type ResolveOptions } from '@metar/airports';
import { enrich, evaluateHighlights, parseMetar, resolveLocale } from '@metar/core';
import { AllProvidersUnavailableError, NoReportAvailableError, type Gateway } from '@metar/gateway';
import { buildViewModel } from '@metar/viewmodel';
import {
  IpcError,
  type AppStatus,
  type GetReportResult,
  type SearchAirportsResult,
  type Settings,
} from '../shared/ipc.ts';
import { assertValidIcao, clampLimit, clampQuery } from './validation.ts';

export interface ServicesDeps {
  gateway: Gateway;
  isOnline: () => Promise<boolean>;
  airportIndexGeneratedAt: string;
  appVersion: string;
  getSettings: () => Promise<Settings>;
  /** RF-PKG-11 — "desconhecida" fora de um pacote gerado por `build:desktop`. */
  buildDateUtc?: string;
  /** RF-REL-15 — resultado (assíncrono, em segundo plano) da última verificação de versão nova. */
  getUpdateInfo?: () => AppStatus['updateAvailable'];
}

export interface Services {
  searchAirports(q: string, limit?: number): Promise<SearchAirportsResult>;
  getReport(icao: string, runway?: string): Promise<GetReportResult>;
  getRawReport(icao: string): Promise<string>;
  getStatus(): Promise<AppStatus>;
}

export function createServices(deps: ServicesDeps): Services {
  async function findAirport(icao: string, opts?: ResolveOptions) {
    const matches = resolveAirport(icao, { limit: 1, ...opts });
    const airport = matches[0];
    if (airport === undefined) {
      throw new IpcError('AIRPORT_NOT_FOUND', `Aeroporto não encontrado: ${icao}`);
    }
    return airport;
  }

  return {
    async searchAirports(q, limit) {
      const query = clampQuery(q);
      const results = resolveAirport(query, { limit: clampLimit(limit) });
      return { query, ambiguous: isAmbiguous(results), results };
    },

    async getReport(icaoInput, runway) {
      const icao = assertValidIcao(icaoInput);
      const airport = await findAirport(icao);

      let result;
      try {
        result = await deps.gateway.getReport(icao);
      } catch (err) {
        if (err instanceof NoReportAvailableError) {
          throw new IpcError('NO_REPORT_AVAILABLE', err.message);
        }
        if (err instanceof AllProvidersUnavailableError) {
          // RF-IPC-6 — offline sem cache é OFFLINE, não ALL_PROVIDERS_UNAVAILABLE.
          const code = err.causes.includes('offline') ? 'OFFLINE' : 'ALL_PROVIDERS_UNAVAILABLE';
          throw new IpcError(code, err.message);
        }
        throw err;
      }

      const now = new Date();
      const obs = parseMetar(result.report.raw, {
        now,
        ...(result.report.observedAtUtc !== undefined ? { observedAt: new Date(result.report.observedAtUtc) } : {}),
      });
      const runways = runwaysOf(icao);
      const enriched = enrich(obs, {
        now,
        ...(airport.elevationFt !== undefined ? { airportElevationFt: airport.elevationFt } : {}),
        runways,
      });
      // RNF-GEN-7 — o conteúdo do relatório sai no idioma das configurações, não só a casca.
      const locale = resolveLocale((await deps.getSettings()).language);
      const highlights = evaluateHighlights(enriched, { locale });
      const viewModel = buildViewModel(
        obs,
        enriched,
        highlights,
        { icao: airport.icao, name: airport.name, ...(airport.city !== undefined ? { city: airport.city } : {}), country: airport.country },
        { locale, ...(runway !== undefined ? { selectedRunway: runway } : {}) },
      );

      return {
        viewModel,
        meta: {
          provider: result.report.provider,
          fromCache: result.report.fromCache,
          ageMinutes: result.report.ageMinutes,
          offline: result.offline,
        },
      };
    },

    async getRawReport(icaoInput) {
      const icao = assertValidIcao(icaoInput);
      try {
        const result = await deps.gateway.getReport(icao);
        return result.report.raw;
      } catch (err) {
        if (err instanceof NoReportAvailableError) throw new IpcError('NO_REPORT_AVAILABLE', err.message);
        if (err instanceof AllProvidersUnavailableError) {
          const code = err.causes.includes('offline') ? 'OFFLINE' : 'ALL_PROVIDERS_UNAVAILABLE';
          throw new IpcError(code, err.message);
        }
        throw err;
      }
    },

    async getStatus() {
      const updateAvailable = deps.getUpdateInfo?.();
      return {
        version: deps.appVersion,
        buildDateUtc: deps.buildDateUtc ?? 'desconhecida',
        online: await deps.isOnline(),
        providers: [],
        airportIndexGeneratedAt: deps.airportIndexGeneratedAt,
        ...(updateAvailable !== undefined ? { updateAvailable } : {}),
      };
    },
  };
}
