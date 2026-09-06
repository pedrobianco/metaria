/** SDD-09 — tipos do gateway. Só devolve texto bruto e metadados; não interpreta METAR. */

export interface RawReport {
  icao: string;
  raw: string;
  /** Instante absoluto informado pelo provedor, quando houver — RF-GW-6. */
  observedAtUtc?: string;
  receivedAtUtc: string;
  provider: string;
  fromCache: boolean;
  ageMinutes: number;
}

export interface WeatherProvider {
  id: string;
  supports(icao: string): boolean;
  fetchLatest(icao: string, signal: AbortSignal): Promise<RawReport>;
}

/**
 * RF-GW-7 — três erros distintos, nunca confundidos.
 *
 * Sem parâmetro-propriedade (`constructor(readonly x)`): o Node do próprio Electron carrega
 * `main`/`preload` em modo só-apagar-tipos, que não sabe transformar essa sintaxe — só remover
 * anotação pura. Ficou explícito de propósito, não por engano.
 */
export class AirportNotFoundError extends Error {
  readonly icao: string;
  constructor(icao: string) {
    super(`Aeroporto não encontrado: ${icao}`);
    this.name = 'AirportNotFoundError';
    this.icao = icao;
  }
}

export class NoReportAvailableError extends Error {
  readonly icao: string;
  constructor(icao: string) {
    super(`Estação existe, mas não há METAR disponível: ${icao}`);
    this.name = 'NoReportAvailableError';
    this.icao = icao;
  }
}

export class AllProvidersUnavailableError extends Error {
  readonly icao: string;
  readonly causes: readonly unknown[];
  constructor(icao: string, causes: readonly unknown[]) {
    super(`Nenhum provedor disponível para ${icao}`);
    this.name = 'AllProvidersUnavailableError';
    this.icao = icao;
    this.causes = causes;
  }
}

export interface GetReportResult {
  report: RawReport;
  offline: boolean;
}
