/** SDD-10 (RF-IPC-4) — toda entrada do renderer é validada no main antes do uso. */

import { IpcError } from '../shared/ipc.ts';

const ICAO_RE = /^[A-Z0-9]{4}$/;
const MAX_QUERY_LEN = 100;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

export function assertValidIcao(icao: string): string {
  const upper = icao.trim().toUpperCase();
  if (!ICAO_RE.test(upper)) {
    throw new IpcError('INVALID_ICAO', `ICAO inválido: "${icao}". Esperado 4 letras/números.`);
  }
  return upper;
}

export function clampQuery(q: string): string {
  return q.slice(0, MAX_QUERY_LEN);
}

export function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit) || limit < 1) return DEFAULT_LIMIT;
  return Math.min(Math.floor(limit), MAX_LIMIT);
}
