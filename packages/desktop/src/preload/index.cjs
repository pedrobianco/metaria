/**
 * SDD-10 (RF-IPC-3) — ponte tipada via contextBridge. `.cjs` de propósito, escrito à mão: o
 * preload sandboxed (RNF-IPC-3) não tem suporte completo a ESM no Electron, e compilar a partir
 * de shared/ipc.ts puxaria transitivamente arquivos que usam `import.meta` (incompatível com
 * saída CommonJS). Os canais e o formato do erro espelham `shared/ipc.ts` — se um mudar, o outro
 * também precisa mudar. `shared/ipc.ts` continua sendo a fonte de verdade para quem só usa TIPOS
 * (o `web`, via `@metar/desktop/shared`).
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const IPC_CHANNELS = {
  searchAirports: 'airports:search',
  getReport: 'metar:get',
  getRawReport: 'metar:raw',
  getStatus: 'app:status',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  downloadUpdate: 'update:download',
};

class IpcError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'IpcError';
    this.code = code;
  }
}

function isErrorPayload(v) {
  return typeof v === 'object' && v !== null && 'error' in v;
}

async function invoke(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (isErrorPayload(result)) throw new IpcError(result.error.code, result.error.message);
  return result;
}

const bridge = {
  searchAirports: (q, limit) => invoke(IPC_CHANNELS.searchAirports, q, limit),
  getReport: (icao, runway) => invoke(IPC_CHANNELS.getReport, icao, runway),
  getRawReport: (icao) => invoke(IPC_CHANNELS.getRawReport, icao),
  getStatus: () => invoke(IPC_CHANNELS.getStatus),
  getSettings: () => invoke(IPC_CHANNELS.getSettings),
  setSettings: (patch) => invoke(IPC_CHANNELS.setSettings, patch),
  downloadUpdate: () => invoke(IPC_CHANNELS.downloadUpdate),
};

// RF-IPC-3 — só isto fica visível em window.metar; nada mais.
contextBridge.exposeInMainWorld('metar', bridge);
