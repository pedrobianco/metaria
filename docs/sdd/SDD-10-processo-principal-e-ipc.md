# SDD-10 — Processo principal e IPC

> **Substitui a antiga SDD-10 (API HTTP).** `DEC-5`: a aplicação é **desktop (.exe para Windows)**, não web. Não existe servidor HTTP, não existe porta aberta, não existe CORS.

Pacote `@metar/desktop`, dividido em `src/main/` (Node) e `src/preload/`.

## Divisão de processos

| Processo | Roda | Responsabilidade |
|---|---|---|
| **Main** (Node) | `packages/desktop/src/main` | Rede, disco, cache, índice de aeroportos, parser, enrichment, regras, ViewModel |
| **Preload** | `packages/desktop/src/preload` | Ponte tipada via `contextBridge`. Nenhuma lógica. |
| **Renderer** (Chromium) | `packages/web` | Só interface. **Nunca** acessa rede nem disco. |

- `RF-IPC-1` Todo o pipeline — gateway → parser → validate → enrich → highlights → ViewModel — roda no **processo principal**. O renderer recebe apenas `WeatherViewModel` pronto, o que satisfaz `RNF-VM-1` por construção.
- `DEC-6` O renderer não faz requisições de rede. Isso elimina o CORS e mantém a chave da REDEMET fora do Chromium.

## Segurança da janela

```ts
new BrowserWindow({
  webPreferences: {
    preload: path.join(__dirname, '../preload/index.js'),
    contextIsolation: true,     // RNF-IPC-1
    nodeIntegration: false,     // RNF-IPC-2
    sandbox: true,              // RNF-IPC-3
    webSecurity: true,
  },
});
```

| ID | Requisito |
|---|---|
| `RNF-IPC-1` | `contextIsolation: true` — obrigatório. |
| `RNF-IPC-2` | `nodeIntegration: false` — o renderer não enxerga `require`. |
| `RNF-IPC-3` | `sandbox: true`. |
| `RNF-IPC-4` | CSP restritiva no HTML do renderer; sem `unsafe-eval`; sem CDN — todo asset é local. |
| `RNF-IPC-5` | `setWindowOpenHandler` nega qualquer janela nova; links externos abrem no navegador do sistema via `shell.openExternal`, apenas para domínios da lista de atribuição. |
| `RNF-IPC-6` | `will-navigate` bloqueia navegação para fora do app. |
| `RNF-IPC-7` | Em produção o renderer carrega de `file://`; o servidor Vite só existe em desenvolvimento. |

## Contrato IPC

Canais `invoke/handle` (request-response). Nenhum canal `send` sem resposta na v1.

```ts
// packages/desktop/src/shared/ipc.ts — compartilhado por main, preload e renderer
export interface MetarBridge {
  searchAirports(q: string, limit?: number):
    Promise<{ query: string; ambiguous: boolean; results: ResolvedAirport[] }>;

  getReport(icao: string, runway?: string):
    Promise<{ viewModel: WeatherViewModel; meta: ReportMeta }>;

  getRawReport(icao: string): Promise<string>;

  getStatus(): Promise<AppStatus>;      // provedores, breakers, idade do índice, versão, online
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
}

export interface ReportMeta {
  provider: string; fromCache: boolean; ageMinutes: number; offline: boolean;
}
export interface Settings {
  language: 'pt-BR' | 'en-US';
  theme: 'system' | 'light' | 'dark';
  redemetApiKey?: string;
  crosswindHighlightKt: number;         // RF-HL-10
  startupAirport?: string;              // RF-UI-3 — último aeroporto visto
  startupRunway?: string;               // RF-UI-3 — última pista selecionada
}

// RF-REL-15 — resultado (em segundo plano, no máximo 1x/dia) da verificação de versão nova.
export interface UpdateInfo { version: string; url: string; }
export interface ProviderStatus { id: string; breakerOpen: boolean; }

export interface AppStatus {
  version: string;
  buildDateUtc: string;                 // RF-PKG-11 — "desconhecida" fora de um pacote empacotado
  online: boolean;
  providers: ProviderStatus[];
  airportIndexGeneratedAt: string;
  updateAvailable?: UpdateInfo;         // RF-REL-15 — presente só quando há versão mais nova
}
```

| ID | Requisito |
|---|---|
| `RF-IPC-2` | Canais expostos: `airports:search`, `metar:get`, `metar:raw`, `app:status`, `settings:get`, `settings:set`, `update:download`. Lista fechada. |
| `RF-IPC-3` | O preload expõe **apenas** `window.metar` com esses métodos, via `contextBridge.exposeInMainWorld`. Nada mais. |
| `RF-IPC-4` | Toda entrada vinda do renderer é validada no main antes do uso (ICAO contra `^[A-Z0-9]{4}$`, `limit` numérico com teto, `q` com tamanho máximo). |
| `RF-IPC-5` | Erros atravessam o IPC como `{ error: { code, message } }` — nunca uma exceção serializada com *stack trace*. |
| `RF-IPC-6` | Códigos de erro: `INVALID_ICAO`, `AIRPORT_NOT_FOUND`, `NO_REPORT_AVAILABLE`, `ALL_PROVIDERS_UNAVAILABLE`, `OFFLINE`, `UPDATE_FAILED`. `AIRPORT_NOT_FOUND` e `NO_REPORT_AVAILABLE` seguem distintos. |

## Estado local

- `RF-IPC-7` Diretório de dados: `app.getPath('userData')`.
  - `settings.json` — preferências e chave da REDEMET.
  - `cache/reports.json` — cache L2 do gateway (`RNF-GW-2`).
  - `window-state.json` — posição e tamanho da janela.
- `RF-IPC-8` A chave da REDEMET fica em `settings.json`, informada pelo usuário na tela de configurações. **Nunca** no repositório, nunca embutida no binário.
- `RNF-IPC-8` Gravação atômica (escreve em `.tmp` e renomeia) para não corromper os arquivos se o app fechar no meio.

## Comportamento offline

- `RF-IPC-9` A busca de aeroportos funciona **100 % offline** — o índice é embarcado (`SDD-08`).
- `RF-IPC-10` Sem internet, `metar:get` devolve o cache L2 com `offline: true` e `ageMinutes`; se não houver cache, erro `OFFLINE`.
- `RF-IPC-11` O status de conectividade aparece na interface de forma permanente, não como um popup.

## Ciclo de vida

| ID | Requisito |
|---|---|
| `RF-IPC-12` | Instância única (`requestSingleInstanceLock`); abrir de novo foca a janela existente. |
| `RF-IPC-13` | Posição e tamanho da janela restaurados na abertura, validados contra os monitores atuais. |
| `RF-IPC-14` | Índice de aeroportos carregado de forma preguiçosa, na primeira busca, para não atrasar a abertura. |
| `RNF-IPC-9` | Janela visível em menos de 2 s numa máquina comum. |

## Critérios de aceitação

- `CA-IPC-1` `window.metar` expõe exatamente os 7 métodos do contrato — teste enumera as chaves.
- `CA-IPC-2` `window.require`, `window.process` e `window.module` são `undefined` no renderer.
- `CA-IPC-3` `metar:get` com `"SB"` devolve `INVALID_ICAO` sem tocar na rede.
- `CA-IPC-4` Com a rede desligada e cache povoado, `metar:get` devolve `offline: true` e o ViewModel do cache.
- `CA-IPC-5` Com a rede desligada e cache vazio, devolve `OFFLINE` — e a busca de aeroportos continua funcionando.
- `CA-IPC-6` Nenhuma requisição de rede parte do renderer (verificado por teste E2E que intercepta o tráfego do Chromium).
- `CA-IPC-7` Testes de main usam gateway *mockado*; nenhum teste acessa a rede. `RNF-TST-1`
