/**
 * SDD-11 — App (renderer). `window.metar` é sempre um dublê nestes testes: o renderer nunca
 * acessa rede nem disco (DEC-6) e o `window.metar` real só existe dentro do Electron (RF-IPC-3) —
 * exatamente o que já motiva `mock-bridge.ts` para uso manual em `npm run dev`.
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetReportResult, MetarBridge, ResolvedAirport, Settings } from '@metar/desktop/shared';
import { IpcError } from '@metar/desktop/shared';
import App from '../src/App.tsx';

const SBKP: ResolvedAirport = { icao: 'SBKP', iata: 'VCP', name: 'Viracopos International Airport', city: 'Campinas', country: 'BR', lat: -23.0074, lon: -47.1345, confidence: 1, matchedOn: 'icao' };
const SBGR: ResolvedAirport = { icao: 'SBGR', iata: 'GRU', name: 'Guarulhos International Airport', city: 'São Paulo', country: 'BR', lat: -23.4356, lon: -46.4731, confidence: 0.9, matchedOn: 'municipality' };

function fullReport(overrides: Partial<GetReportResult['meta']> = {}, runway = '15'): GetReportResult {
  return {
    viewModel: {
      header: { icao: 'SBKP', name: SBKP.name, city: 'Campinas', country: 'BR', observedLabel: '06/09 03:00 UTC', ageLabel: 'há 18 min', stale: false, badges: [], raw: 'METAR SBKP 060300Z 15015G25KT 4000 -RA BKN012 24/22 Q1013' },
      highlights: [{ id: 'RF-HL-9', severity: 'ATENCAO', icon: 'wind', text: 'Rajada de vento (até 25 kt).' }],
      blocks: [{ id: 'WIND', title: 'Vento', primary: '150° / 15 kt' }],
      runway: {
        selected: runway,
        suggestedIdent: '15',
        components: [
          { ident: '15', headwindLabel: 'proa', headwindKt: 14, crosswindKt: 6, crosswindSide: 'direita', indeterminateVrb: false, gustLine: 'rajada: proa 23 kt / cruzado 9 kt pela direita' },
          { ident: '33', headwindLabel: 'cauda', headwindKt: 14, crosswindKt: 6, crosswindSide: 'esquerda', indeterminateVrb: false },
        ],
      },
      decoded: [{ token: 'METAR', explanation: 'tipo de informe' }],
      attribution: ['NOAA / Aviation Weather Center'],
      disclaimer: 'O Metaria descreve as condições relatadas no METAR.',
    },
    meta: { provider: 'awc', fromCache: false, ageMinutes: 18, offline: false, ...overrides },
  };
}

function makeBridge(overrides: Partial<MetarBridge> = {}): MetarBridge {
  return {
    async searchAirports(q) {
      return { query: q, ambiguous: false, results: [] };
    },
    async getReport() {
      throw new IpcError('AIRPORT_NOT_FOUND', 'não encontrado');
    },
    async getRawReport() {
      return '';
    },
    async getStatus() {
      return { version: '0.1.0-test', buildDateUtc: '2026-09-06T12:00:00.000Z', online: true, providers: [], airportIndexGeneratedAt: '2026-09-06T00:00:00.000Z' };
    },
    async getSettings() {
      return { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15 };
    },
    async setSettings(patch: Partial<Settings>) {
      return { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15, ...patch };
    },
    async downloadUpdate() {
      return undefined;
    },
    ...overrides,
  };
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true });
  window.metar = makeBridge();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function typeSearch(query: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: query } });
}

describe('SDD-11 — busca (RF-UI-1)', () => {
  it('RF-UI-1: consulta ambígua mostra a lista de desambiguação com ICAO, nome, cidade e país', async () => {
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: true, results: [SBKP, SBGR] };
      },
    });
    render(<App />);
    await typeSearch('Sao Paulo');

    await waitFor(() => expect(screen.getByText(/Mais de um aeroporto encontrado/)).toBeInTheDocument());
    expect(screen.getByText(/SBKP.*Viracopos International Airport.*Campinas.*BR/)).toBeInTheDocument();
    expect(screen.getByText(/SBGR.*Guarulhos International Airport.*São Paulo.*BR/)).toBeInTheDocument();
  });

  it('RF-UI-10: o botão de atualizar chama getReport de novo para o mesmo aeroporto/pista', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      getReport,
    });
    render(<App />);
    await typeSearch('SBKP');
    await waitFor(() => expect(screen.getByText(/Viracopos International Airport/)).toBeInTheDocument());
    expect(getReport).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(getReport).toHaveBeenCalledTimes(2));
    expect(getReport).toHaveBeenLastCalledWith('SBKP', '15');
  });
});

describe('SDD-11 — RF-UI-3: estado da sessão restaurado na abertura', () => {
  it('com startupAirport/startupRunway salvos, carrega esse relatório sozinho, sem busca manual', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({
      async getSettings() {
        return { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15, startupAirport: 'SBKP', startupRunway: '33' };
      },
      getReport,
    });
    render(<App />);
    await waitFor(() => expect(getReport).toHaveBeenCalledWith('SBKP', '33'));
  });

  it('sem startupAirport salvo, não chama getReport sozinho', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({ getReport });
    render(<App />);
    await waitFor(() => expect(screen.getByRole('textbox')).toBeInTheDocument());
    expect(getReport).not.toHaveBeenCalled();
  });
});

describe('SDD-11 — RF-UI-4: METAR bruto e cópia', () => {
  it('o METAR bruto fica atrás de um clique e tem botão de copiar', async () => {
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      async getReport() {
        return fullReport();
      },
    });
    render(<App />);
    await typeSearch('SBKP');
    await waitFor(() => expect(screen.getByText('METAR bruto')).toBeInTheDocument());

    fireEvent.click(screen.getByText('METAR bruto'));
    expect(screen.getByText(/METAR SBKP 060300Z/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('METAR SBKP 060300Z'));
    expect(screen.getByRole('button', { name: 'Copiado' })).toBeInTheDocument();
  });
});

describe('SDD-15 — RF-REL-17 / RF-PKG-10: aviso discreto de versão nova, com link para o navegador do sistema', () => {
  it('mostra a versão e um link (target=_blank, pelo setWindowOpenHandler/RNF-IPC-5) para a release', async () => {
    window.metar = makeBridge({
      async getStatus() {
        return {
          version: '0.1.0-test',
          buildDateUtc: 'x',
          online: true,
          providers: [],
          airportIndexGeneratedAt: 'x',
          updateAvailable: { version: '0.2.0', url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0' },
        };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText(/Nova versão disponível: 0.2.0/)).toBeInTheDocument());
    const link = screen.getByRole('link', { name: 'Ver no GitHub' });
    expect(link).toHaveAttribute('href', 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('RF-REL-19: o botão baixa a atualização — e o download só parte de clique do usuário', async () => {
    const downloadUpdate = vi.fn().mockResolvedValue(undefined);
    window.metar = makeBridge({
      async getStatus() {
        return { version: '0.1.0-test', buildDateUtc: 'x', online: true, providers: [], airportIndexGeneratedAt: 'x', updateAvailable: { version: '0.2.0', url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0' } };
      },
      downloadUpdate,
    });
    render(<App />);

    const button = await screen.findByRole('button', { name: 'Baixar e instalar' });
    expect(downloadUpdate, 'nada pode ser baixado antes do clique (DEC-8)').not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(downloadUpdate).toHaveBeenCalledTimes(1);
    expect(downloadUpdate).toHaveBeenCalledWith(); // sem argumento: o renderer não escolhe URL
    expect(await screen.findByRole('button', { name: 'Baixando…' })).toBeDisabled();
  });

  it('RF-REL-22: download que falha mostra o erro e mantém o link para baixar à mão', async () => {
    window.metar = makeBridge({
      async getStatus() {
        return { version: '0.1.0-test', buildDateUtc: 'x', online: true, providers: [], airportIndexGeneratedAt: 'x', updateAvailable: { version: '0.2.0', url: 'https://github.com/pedrobianco/metaria/releases/tag/v0.2.0' } };
      },
      async downloadUpdate() {
        throw new IpcError('UPDATE_FAILED', 'hash não confere');
      },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Baixar e instalar' }));

    await waitFor(() => expect(screen.getByText(/Não foi possível baixar a atualização/)).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Ver no GitHub' })).toBeInTheDocument();
    // A mensagem vem da tradução da interface, não do texto que o processo principal mandou
    // (RNF-GEN-7) — senão o erro sairia sempre em português.
    expect(screen.queryByText(/hash não confere/)).not.toBeInTheDocument();
  });

  it('sem versão nova, nenhum aviso aparece — nada é baixado nem instalado sozinho (DEC-8)', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole('textbox')).toBeInTheDocument());
    expect(screen.queryByText(/Nova versão disponível/)).not.toBeInTheDocument();
  });
});

describe('SDD-11 — RF-UI-7 / RF-IPC-11: indicador de conectividade permanente', () => {
  it('aparece sempre na topbar, online e offline, nunca como popup', async () => {
    window.metar = makeBridge({
      async getStatus() {
        return { version: '0.1.0-test', buildDateUtc: 'x', online: false, providers: [], airportIndexGeneratedAt: 'x' };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText('Offline')).toBeInTheDocument());
    expect(screen.getByText('Offline').closest('.topbar')).not.toBeNull();
  });
});

describe('SDD-11 — lista simples de resultados (mais de um, sem empate de confiança)', () => {
  it('mostra a lista de resultados sem o texto de "ambíguo" quando não há empate', async () => {
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP, SBGR] };
      },
    });
    render(<App />);
    await typeSearch('Aeroporto');
    await waitFor(() => expect(screen.getByText(/Viracopos International Airport/)).toBeInTheDocument());
    expect(screen.queryByText(/Mais de um aeroporto encontrado/)).not.toBeInTheDocument();
    expect(screen.getByText(/Guarulhos International Airport/)).toBeInTheDocument();
  });
});

describe('SDD-11 — RF-UI-8: tela de Configurações', () => {
  it('abre, edita e salva via setSettings', async () => {
    const setSettings = vi.fn().mockImplementation(async (patch: Partial<Settings>) => ({ language: 'pt-BR', theme: 'dark', crosswindHighlightKt: 15, ...patch }));
    window.metar = makeBridge({ setSettings });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
    expect(screen.getByText('Configurações')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Limiar de vento cruzado (kt)'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(setSettings).toHaveBeenCalledWith(expect.objectContaining({ crosswindHighlightKt: 20 })));
  });

  it('RNF-GEN-7: trocar o idioma recarrega o relatório — o conteúdo é montado no processo principal', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      getReport,
      async setSettings(patch: Partial<Settings>) {
        return { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15, ...patch };
      },
    });
    render(<App />);
    await typeSearch('SBKP');
    await waitFor(() => expect(screen.getByText(/Viracopos International Airport/)).toBeInTheDocument());
    expect(getReport).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
    fireEvent.change(screen.getByLabelText('Idioma'), { target: { value: 'en' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(getReport).toHaveBeenCalledTimes(2));
  });

  it('mudar só o tema não recarrega o relatório — nada do conteúdo depende dele', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      getReport,
    });
    render(<App />);
    await typeSearch('SBKP');
    await waitFor(() => expect(screen.getByText(/Viracopos International Airport/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
    fireEvent.change(screen.getByLabelText('Tema'), { target: { value: 'dark' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByText('Configurações')).not.toBeInTheDocument());
    expect(getReport).toHaveBeenCalledTimes(1);
  });

  it('botão Fechar dispensa a tela sem salvar', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
    expect(screen.getByText('Configurações')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByText('Configurações')).not.toBeInTheDocument();
  });
});

describe('SDD-11 — RF-UI-9 / RF-PKG-13: tela Sobre', () => {
  it('mostra versão, data do build, data do índice, atribuições e aviso de escopo', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Sobre' }));

    await waitFor(() => expect(screen.getByText(/Versão: 0.1.0-test/)).toBeInTheDocument());
    expect(screen.getByText(/Build gerado em: 2026-09-06T12:00:00.000Z/)).toBeInTheDocument();
    expect(screen.getByText(/Índice de aeroportos gerado em/)).toBeInTheDocument();
    expect(screen.getByText(/NOAA\/AWC, DECEA\/REDEMET, OurAirports/)).toBeInTheDocument();
    expect(screen.getByText(/não avalia aptidão operacional/)).toBeInTheDocument();
    expect(screen.getByText(/SmartScreen/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByText(/NOAA\/AWC/)).not.toBeInTheDocument();
  });
});

describe('SDD-11 — RNF-UI-3: quatro estados distintos', () => {
  async function renderWithReportError(err: unknown) {
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      async getReport() {
        throw err;
      },
    });
    render(<App />);
    await typeSearch('SBKP');
  }

  it('aeroporto não encontrado', async () => {
    await renderWithReportError(new IpcError('AIRPORT_NOT_FOUND', 'x'));
    await waitFor(() => expect(screen.getByText('Aeroporto não encontrado.')).toBeInTheDocument());
  });

  it('sem METAR disponível', async () => {
    await renderWithReportError(new IpcError('NO_REPORT_AVAILABLE', 'x'));
    await waitFor(() => expect(screen.getByText(/não há METAR disponível/)).toBeInTheDocument());
  });

  it('offline sem cache', async () => {
    await renderWithReportError(new IpcError('OFFLINE', 'x'));
    await waitFor(() => expect(screen.getByText(/Sem conexão e sem dado em cache/)).toBeInTheDocument());
  });

  it('provedores indisponíveis, mas com dado antigo em cache (offline com cache)', async () => {
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      async getReport() {
        return fullReport({ fromCache: true, offline: true, ageMinutes: 90 });
      },
    });
    render(<App />);
    await typeSearch('SBKP');
    await waitFor(() => expect(screen.getByText(/dado em cache/)).toBeInTheDocument());
    expect(screen.getByText(/Offline/)).toBeInTheDocument();
  });
});

describe('SDD-11 — RNF-UI-6: atalhos de teclado', () => {
  it('Ctrl+L foca a busca, F5 atualiza, Ctrl+, abre Configurações', async () => {
    const getReport = vi.fn().mockResolvedValue(fullReport());
    window.metar = makeBridge({
      async searchAirports(q) {
        return { query: q, ambiguous: false, results: [SBKP] };
      },
      getReport,
    });
    render(<App />);
    await typeSearch('SBKP');
    // Espera o relatório de fato renderizar — `icao` só fica definido depois que a promise de
    // getReport resolve e o estado é aplicado; esperar só a contagem da chamada seria cedo demais.
    await waitFor(() => expect(screen.getByText(/Viracopos International Airport/)).toBeInTheDocument());
    expect(getReport).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.keyDown(window, { key: 'F5' });
    });
    await waitFor(() => expect(getReport).toHaveBeenCalledTimes(2));

    const input = screen.getByRole('textbox');
    input.blur();
    act(() => {
      fireEvent.keyDown(window, { key: 'l', ctrlKey: true });
    });
    expect(input).toHaveFocus();

    act(() => {
      fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    });
    expect(screen.getByText('Configurações')).toBeInTheDocument();
  });
});
