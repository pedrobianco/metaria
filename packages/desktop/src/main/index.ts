/**
 * SDD-10 — processo principal. Único arquivo do pacote que importa `electron` de verdade;
 * roda só dentro do binário do Electron (`require('electron')` fora dele não devolve a API).
 */

import { setIndexPath } from '@metar/airports';
import { createAwcProvider, createGateway, createL2Cache, createRedemetProvider, createTgftpProvider } from '@metar/gateway';
import { app, BrowserWindow, ipcMain, Menu, nativeTheme, screen, session, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { UpdateAvailable } from './update-check.ts';
import { IPC_CHANNELS, IpcError, type IpcErrorPayload } from '../shared/ipc.ts';
import { createServices } from './services.ts';
import { createSettingsStore } from './settings.ts';
import { checkForUpdate, fetchLatestReleaseFromGithub } from './update-check.ts';
import { downloadUpdate } from './update-download.ts';
import { createWindowStateStore, fitsAnyDisplay, type Display } from './window-state.ts';

const isDev = process.env.NODE_ENV === 'development';
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const ALLOWED_EXTERNAL_HOSTS = new Set(['github.com', 'aviationweather.gov', 'decea.mil.br', 'ourairports.com']);

const userDataDir = app.getPath('userData');
const settingsStore = createSettingsStore(path.join(userDataDir, 'settings.json'));
const windowStateStore = createWindowStateStore(path.join(userDataDir, 'window-state.json'));

async function isOnline(): Promise<boolean> {
  const { lookup } = await import('node:dns/promises');
  try {
    await lookup('aviationweather.gov');
    return true;
  } catch {
    return false;
  }
}

/** RF-PKG-11 — escrito por scripts/prepare-package-json.ts; não existe em dev (não empacotado). */
async function readBuildDateUtc(): Promise<string> {
  try {
    const raw = await readFile(path.join(app.getAppPath(), 'packages-out/desktop/build-info.json'), 'utf8');
    return (JSON.parse(raw) as { buildDateUtc: string }).buildDateUtc;
  } catch {
    return 'desconhecida';
  }
}

let updateAvailable: UpdateAvailable | undefined;

/** RF-REL-15/16 — em segundo plano, nunca atrasa a abertura da janela (RNF-IPC-9). */
function checkForUpdateInBackground(): void {
  void checkForUpdate({
    currentVersion: app.getVersion(),
    cachePath: path.join(userDataDir, 'update-check.json'),
    fetchLatestRelease: fetchLatestReleaseFromGithub(),
  }).then((found) => {
    updateAvailable = found;
  });
}

/**
 * RF-REL-19..22 — só roda por clique do usuário. O renderer não manda URL: usamos a release que
 * o próprio main verificou, então não há como pedir download de um endereço arbitrário.
 */
async function downloadAndOpenUpdate(): Promise<void> {
  const assets = updateAvailable?.assets;
  if (assets === undefined) {
    throw new IpcError('UPDATE_FAILED', 'A release não traz o instalador e os checksums — use o link para baixar à mão.');
  }

  let installerPath: string;
  try {
    installerPath = await downloadUpdate({ assets, destDir: app.getPath('downloads') });
  } catch (err) {
    throw new IpcError('UPDATE_FAILED', err instanceof Error ? err.message : 'Falha ao baixar a atualização.');
  }

  const openError = await shell.openPath(installerPath);
  if (openError !== '') {
    throw new IpcError('UPDATE_FAILED', `Instalador baixado em ${installerPath}, mas não foi possível abrir: ${openError}`);
  }

  // RF-REL-21 — o NSIS precisa do app fechado para substituir os arquivos. O respiro deixa a
  // resposta do IPC chegar ao renderer antes de a janela sumir.
  setTimeout(() => app.quit(), 1000);
}

async function buildServices() {
  const settings = await settingsStore.get();
  const gateway = createGateway({
    providers: [createAwcProvider(), createRedemetProvider(settings.redemetApiKey), createTgftpProvider()],
    l2Cache: createL2Cache(path.join(userDataDir, 'cache', 'reports.json')),
    isOnline,
  });
  return createServices({
    gateway,
    isOnline,
    airportIndexGeneratedAt: 'desconhecida', // RF-UI-9 — preenchido quando @metar/airports expuser a data do índice
    appVersion: app.getVersion(),
    buildDateUtc: await readBuildDateUtc(),
    getUpdateInfo: () => updateAvailable?.info,
    getSettings: settingsStore.get,
  });
}

function toErrorPayload(err: unknown): IpcErrorPayload {
  if (err instanceof IpcError) return { code: err.code, message: err.message };
  return { code: 'ALL_PROVIDERS_UNAVAILABLE', message: 'Erro interno inesperado.' };
}

/** RF-IPC-5 — nunca deixa uma exceção crua atravessar o IPC. */
function wrap<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  return async (_event: Electron.IpcMainInvokeEvent, ...args: A): Promise<R | { error: IpcErrorPayload }> => {
    try {
      return await fn(...args);
    } catch (err) {
      return { error: toErrorPayload(err) };
    }
  };
}

// RNF-UI-4 — tema claro/escuro (e "seguir o sistema") também no nível nativo do Electron, não só
// no CSS do renderer (App.tsx já alterna `data-theme`).
function applyNativeTheme(theme: 'system' | 'light' | 'dark'): void {
  nativeTheme.themeSource = theme;
}

async function registerHandlers(): Promise<void> {
  const services = await buildServices();
  ipcMain.handle(IPC_CHANNELS.searchAirports, wrap((q: string, limit?: number) => services.searchAirports(q, limit)));
  ipcMain.handle(IPC_CHANNELS.getReport, wrap((icao: string, runway?: string) => services.getReport(icao, runway)));
  ipcMain.handle(IPC_CHANNELS.getRawReport, wrap((icao: string) => services.getRawReport(icao)));
  ipcMain.handle(IPC_CHANNELS.getStatus, wrap(() => services.getStatus()));
  ipcMain.handle(IPC_CHANNELS.getSettings, wrap(() => settingsStore.get()));
  ipcMain.handle(IPC_CHANNELS.downloadUpdate, wrap(() => downloadAndOpenUpdate())); // RF-REL-19
  ipcMain.handle(IPC_CHANNELS.setSettings, wrap(async (patch: Parameters<typeof settingsStore.patch>[0]) => {
    const settings = await settingsStore.patch(patch);
    applyNativeTheme(settings.theme);
    return settings;
  }));
}

async function createMainWindow(): Promise<BrowserWindow> {
  const displays = screenDisplays();
  const state = await windowStateStore.get(displays);

  const win = new BrowserWindow({
    ...(fitsAnyDisplay(state, displays) ? { x: state.x, y: state.y } : {}),
    width: state.width,
    height: state.height,
    show: false,
    icon: path.join(app.getAppPath(), 'build/icon.png'), // RF-PKG-7 — mesmo ícone do .exe, também em dev
    webPreferences: {
      // .cjs escrito à mão, sempre no mesmo lugar a partir da raiz do app — ver preload/index.cjs.
      preload: path.join(app.getAppPath(), 'packages/desktop/src/preload/index.cjs'),
      contextIsolation: true, // RNF-IPC-1
      nodeIntegration: false, // RNF-IPC-2
      sandbox: true, // RNF-IPC-3
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // RNF-IPC-5 — nenhuma janela nova; links externos só para domínios da lista de atribuição.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const host = safeHost(url);
    if (host !== undefined && ALLOWED_EXTERNAL_HOSTS.has(host)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // RNF-IPC-6 — bloqueia navegação para fora do app.
  win.webContents.on('will-navigate', (event, url) => {
    if (isDev && VITE_DEV_SERVER_URL !== undefined && url.startsWith(VITE_DEV_SERVER_URL)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  const persistBounds = () => void windowStateStore.set(win.getBounds());
  win.on('resize', persistBounds);
  win.on('move', persistBounds);

  if (isDev && VITE_DEV_SERVER_URL !== undefined) {
    await win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    // RNF-IPC-7 — a partir da raiz do app, não do arquivo atual: main roda de packages/desktop
    // (dev, .ts) ou packages-out/desktop (empacotado, .js compilado) — profundidades diferentes,
    // mas a raiz do app (onde fica package.json) é sempre a mesma referência estável.
    await win.loadFile(path.join(app.getAppPath(), 'packages/web/dist/index.html'));
  }

  return win;
}

function safeHost(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

function screenDisplays(): Display[] {
  return screen.getAllDisplays().map((d) => ({ bounds: d.bounds }));
}

// RF-IPC-12 — instância única; abrir de novo foca a janela existente.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win !== undefined) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  void app.whenReady().then(async () => {
    // Sem menu nativo (o padrão do Electron vem em inglês, com itens irrelevantes pro app) —
    // busca, configurações e sobre já têm botão próprio na interface.
    Menu.setApplicationMenu(null);

    // RF-APT-1 / RF-PKG-5 — empacotado, o índice vai como extraResource (electron-builder.yml),
    // fora do .asar; em dev, @metar/airports acha sozinho (packages/airports está perto do repo).
    if (app.isPackaged) {
      setIndexPath(path.join(process.resourcesPath, 'data', 'airports.index.json'));
    }

    // RNF-IPC-4 — CSP restritiva; sem unsafe-eval; sem CDN.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'"],
        },
      });
    });

    applyNativeTheme((await settingsStore.get()).theme);
    checkForUpdateInBackground();
    await registerHandlers();
    await createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) void createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
