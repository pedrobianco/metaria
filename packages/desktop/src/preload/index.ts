/**
 * SDD-10 (RF-IPC-3) — ponte tipada via contextBridge. Nenhuma lógica: só encaminha para o main
 * e reconstitui `IpcError` a partir de `{error}` (RF-IPC-5) para o renderer poder capturar
 * normalmente com try/catch.
 */

import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS, IpcError, type IpcErrorPayload, type MetarBridge } from '../shared/ipc.ts';

function isErrorPayload(v: unknown): v is { error: IpcErrorPayload } {
  return typeof v === 'object' && v !== null && 'error' in v;
}

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result: unknown = await ipcRenderer.invoke(channel, ...args);
  if (isErrorPayload(result)) throw new IpcError(result.error.code, result.error.message);
  return result as T;
}

const bridge: MetarBridge = {
  searchAirports: (q, limit) => invoke(IPC_CHANNELS.searchAirports, q, limit),
  getReport: (icao, runway) => invoke(IPC_CHANNELS.getReport, icao, runway),
  getRawReport: (icao) => invoke(IPC_CHANNELS.getRawReport, icao),
  getStatus: () => invoke(IPC_CHANNELS.getStatus),
  getSettings: () => invoke(IPC_CHANNELS.getSettings),
  setSettings: (patch) => invoke(IPC_CHANNELS.setSettings, patch),
};

// RF-IPC-3 — só isto fica visível em window.metar; nada mais.
contextBridge.exposeInMainWorld('metar', bridge);
