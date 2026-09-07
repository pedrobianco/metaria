import { useCallback, useEffect, useRef, useState } from 'react';
import type { GetReportResult, IpcErrorCode, ResolvedAirport, Settings, UpdateInfo } from '@metar/desktop/shared';
import Header from './components/Header.tsx';
import Highlights from './components/Highlights.tsx';
import Blocks from './components/Blocks.tsx';
import RunwayPanel from './components/RunwayPanel.tsx';
import DecodedTokens from './components/DecodedTokens.tsx';
import SearchBar from './components/SearchBar.tsx';
import SettingsPanel from './components/SettingsPanel.tsx';
import AboutPanel from './components/AboutPanel.tsx';
import { DEFAULT_LOCALE, stringsFor, type Strings } from './i18n/index.ts';

function errorMessage(t: Strings, code: IpcErrorCode): string {
  switch (code) {
    case 'INVALID_ICAO':
      return t.airportNotFound;
    case 'AIRPORT_NOT_FOUND':
      return t.airportNotFound;
    case 'NO_REPORT_AVAILABLE':
      return t.noReportAvailable;
    case 'ALL_PROVIDERS_UNAVAILABLE':
      return t.allProvidersUnavailable;
    case 'OFFLINE':
      return t.offlineNoCache;
    case 'UPDATE_FAILED':
      return t.updateFailed;
  }
}

export default function App() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ResolvedAirport[]>([]);
  const [ambiguous, setAmbiguous] = useState(false);
  const [icao, setIcao] = useState<string | undefined>(undefined);
  const [selectedRunway, setSelectedRunway] = useState<string | undefined>(undefined);
  const [report, setReport] = useState<GetReportResult | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(true);
  const [updateAvailable, setUpdateAvailable] = useState<UpdateInfo | undefined>(undefined);
  // RF-REL-19/22 — o download é longo (~108 MB) e sem barra de progresso na v1: o estado ocupado
  // é o que impede o usuário de clicar duas vezes achando que não fez nada.
  const [updateState, setUpdateState] = useState<'idle' | 'downloading' | 'failed'>('idle');
  const [settings, setSettingsState] = useState<Settings>({ language: DEFAULT_LOCALE, theme: 'system', crosswindHighlightKt: 15 });
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const loadReportRef = useRef<(targetIcao: string, runway?: string) => void>(() => undefined);
  const t = stringsFor(settings.language);

  useEffect(() => {
    window.metar
      .getSettings()
      .then((s) => {
        setSettingsState(s);
        // RF-UI-3 — restaura o último aeroporto e pista, uma vez, a partir da BUSCA inicial (não
        // do estado `settings` reativo: o autosave abaixo também escreve startupAirport a cada
        // carga, e reagir a `settings` de novo criaria um loop que carrega o relatório 2x).
        if (s.startupAirport !== undefined) loadReportRef.current(s.startupAirport, s.startupRunway);
      })
      .catch(() => undefined);
    window.metar
      .getStatus()
      .then((s) => {
        setOnline(s.online);
        setUpdateAvailable(s.updateAvailable);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === 'system' ? '' : settings.theme;
  }, [settings.theme]);

  const loadReport = useCallback((targetIcao: string, runway?: string) => {
    setLoading(true);
    setError(undefined);
    window.metar
      .getReport(targetIcao, runway)
      .then((r) => {
        setReport(r);
        setIcao(targetIcao);
        setSelectedRunway(r.viewModel.runway?.selected);
        // RF-UI-3 — estado da sessão (último aeroporto e pista), restaurado na próxima abertura.
        const selected = r.viewModel.runway?.selected;
        window.metar
          .setSettings({ startupAirport: targetIcao, ...(selected !== undefined ? { startupRunway: selected } : {}) })
          .then(setSettingsState)
          .catch(() => undefined);
      })
      .catch((err: { code?: IpcErrorCode; message?: string }) => {
        setError(err.code !== undefined ? errorMessage(t, err.code) : (err.message ?? 'Erro inesperado.'));
      })
      .finally(() => setLoading(false));
  }, [t]);
  loadReportRef.current = loadReport;

  useEffect(() => {
    if (query.trim() === '') {
      setResults([]);
      setAmbiguous(false);
      return;
    }
    const handle = setTimeout(() => {
      window.metar
        .searchAirports(query)
        .then((r) => {
          setResults(r.results);
          setAmbiguous(r.ambiguous);
          if (!r.ambiguous && r.results.length === 1 && r.results[0] !== undefined) {
            loadReport(r.results[0].icao);
          }
        })
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(handle);
  }, [query, loadReport]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (icao !== undefined) loadReport(icao, selectedRunway);
      } else if (ctrl && e.key === ',') {
        e.preventDefault();
        setShowSettings(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [icao, selectedRunway, loadReport]);

  function selectAirport(a: ResolvedAirport) {
    setQuery(a.name);
    setResults([]);
    setAmbiguous(false);
    loadReport(a.icao);
  }

  function selectRunway(ident: string) {
    setSelectedRunway(ident);
    if (icao !== undefined) loadReport(icao, ident);
  }

  const vm = report?.viewModel;

  return (
    <div className="app">
      <div className="topbar">
        <span className="app-name">Metaria</span>
        <SearchBar ref={searchInputRef} value={query} onChange={setQuery} placeholder={t.searchPlaceholder} />
        <span className={`connectivity ${online ? 'online' : 'offline'}`}>{online ? t.online : t.offline}</span>
        <button aria-label={t.settings} onClick={() => setShowSettings(true)}>
          ⚙
        </button>
        <button aria-label={t.about} onClick={() => setShowAbout(true)}>
          ℹ
        </button>
      </div>

      {updateAvailable !== undefined && (
        <p className="update-banner muted">
          {t.updateAvailable(updateAvailable.version)}{' '}
          <button
            onClick={() => {
              setUpdateState('downloading');
              // RF-REL-19 — sem argumento: o processo principal usa a release que ele mesmo
              // verificou, então o renderer não consegue pedir download de endereço arbitrário.
              window.metar
                .downloadUpdate()
                // Sucesso: o app se fecha sozinho para o instalador poder substituir os arquivos
                // (RF-REL-21), então não há estado de "pronto" para mostrar aqui.
                .catch(() => setUpdateState('failed'));
            }}
            disabled={updateState === 'downloading'}
          >
            {updateState === 'downloading' ? t.updateDownloading : t.updateDownload}
          </button>{' '}
          {/* RF-REL-22 — o link continua ali: falhando o download, ainda dá para baixar à mão. */}
          <a href={updateAvailable.url} target="_blank" rel="noreferrer">
            {t.updateAvailableLink}
          </a>
          {updateState === 'failed' && <span className="error"> {t.updateFailed}</span>}
        </p>
      )}

      {ambiguous && results.length > 0 && (
        <div className="card ambiguous">
          <p>{t.ambiguousTitle}</p>
          <ul>
            {results.map((r) => (
              <li key={r.icao}>
                <button onClick={() => selectAirport(r)}>
                  {r.icao} · {r.name} · {r.city ?? ''} · {r.country}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!ambiguous && results.length > 1 && (
        <div className="card">
          <ul>
            {results.map((r) => (
              <li key={r.icao}>
                <button onClick={() => selectAirport(r)}>
                  {r.icao} · {r.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && <p className="loading">{t.loading}</p>}
      {error !== undefined && <p className="error">{error}</p>}

      {vm !== undefined && report !== undefined && (
        <>
          <Header t={t} vm={vm} meta={report.meta} onRefresh={() => icao !== undefined && loadReport(icao, selectedRunway)} />
          <Highlights highlights={vm.highlights} />
          <Blocks blocks={vm.blocks} />
          {vm.runway !== null && <RunwayPanel t={t} panel={vm.runway} selected={selectedRunway ?? vm.runway.selected} onSelect={selectRunway} />}
          <DecodedTokens t={t} decoded={vm.decoded} />
          <footer className="footer">
            <p className="muted">{vm.attribution.join(' · ')}</p>
            <p className="muted disclaimer">{vm.disclaimer}</p>
          </footer>
        </>
      )}

      {showSettings && (
        <SettingsPanel
          t={t}
          settings={settings}
          onSave={(patch) => {
            window.metar
              .setSettings(patch)
              .then((saved) => {
                setSettingsState(saved);
                // RNF-GEN-7 — o conteúdo do relatório (blocos, destaques, tokens) é montado no
                // processo principal no idioma das configurações. Trocar de idioma sem recarregar
                // deixaria a tela metade traduzida até a próxima busca. Compara com o idioma
                // anterior porque o painel envia o rascunho inteiro, não só o que mudou.
                if (saved.language !== settings.language && icao !== undefined) loadReport(icao, selectedRunway);
              })
              .catch(() => undefined);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showAbout && <AboutPanel t={t} onClose={() => setShowAbout(false)} />}
    </div>
  );
}
