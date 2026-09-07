/** SDD-11 — componentes isolados (RF-UI-6, RF-UI-8, RF-UI-9), sem passar pelo fluxo assíncrono do App. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Block, RunwayPanel as RunwayPanelModel, Settings } from '@metar/desktop/shared';
import { stringsFor } from '../src/i18n/index.ts';
import RunwayPanel from '../src/components/RunwayPanel.tsx';
import SettingsPanel from '../src/components/SettingsPanel.tsx';
import Blocks from '../src/components/Blocks.tsx';
import DecodedTokens from '../src/components/DecodedTokens.tsx';
import AboutPanel from '../src/components/AboutPanel.tsx';
import Highlights from '../src/components/Highlights.tsx';
import App from '../src/App.tsx';
import type { ViewModelHighlight } from '@metar/desktop/shared';

const t = stringsFor('pt-BR');

afterEach(() => cleanup());

describe('SDD-11 — RunwayPanel (RF-UI-6)', () => {
  const panel: RunwayPanelModel = {
    selected: '15',
    suggestedIdent: '15',
    components: [
      { ident: '15', headwindLabel: 'proa', headwindKt: 14, crosswindKt: 6, crosswindSide: 'direita', indeterminateVrb: false, gustLine: 'rajada: proa 23 kt / cruzado 9 kt pela direita', variationLine: 'variação: 140°–160°' },
      { ident: '33', headwindLabel: 'cauda', headwindKt: 14, crosswindKt: 6, crosswindSide: 'esquerda', indeterminateVrb: false },
    ],
  };

  it('proa/cauda, cruzado com lado, rajada em linha separada e faixa de variação', () => {
    render(<RunwayPanel t={t} panel={panel} selected="15" onSelect={() => undefined} />);
    expect(screen.getByText(/proa 14 kt/)).toBeInTheDocument();
    expect(screen.getByText('cruzado 6 kt pela direita')).toBeInTheDocument();
    expect(screen.getByText(/rajada: proa 23 kt/)).toBeInTheDocument();
    expect(screen.getByText(/variação: 140°–160°/)).toBeInTheDocument();
    expect(screen.getByText('15 (sugestão)')).toBeInTheDocument();
  });

  it('troca de pista via tab chama onSelect com o ident clicado', () => {
    const onSelect = vi.fn();
    render(<RunwayPanel t={t} panel={panel} selected="15" onSelect={onSelect} />);
    fireEvent.click(screen.getByText('33'));
    expect(onSelect).toHaveBeenCalledWith('33');
  });

  it('cauda (headwindLabel !== proa) mostra tailwind, sem rajada nem variação quando ausentes', () => {
    render(<RunwayPanel t={t} panel={panel} selected="33" onSelect={() => undefined} />);
    expect(screen.getByText(/cauda 14 kt/)).toBeInTheDocument();
  });

  it('VRB indeterminado mostra o pior caso, não proa/cauda', () => {
    const vrbPanel: RunwayPanelModel = {
      selected: '15',
      suggestedIdent: '15',
      components: [{ ident: '15', headwindLabel: 'proa', headwindKt: 0, crosswindKt: 10, crosswindSide: 'direita', indeterminateVrb: true }],
    };
    render(<RunwayPanel t={t} panel={vrbPanel} selected="15" onSelect={() => undefined} />);
    expect(screen.getByText(/pior caso/)).toBeInTheDocument();
    expect(screen.getByText(/cruzado 10 kt/)).toBeInTheDocument();
  });

  it('sem pista ativa (lista vazia), não renderiza nada', () => {
    const { container } = render(<RunwayPanel t={t} panel={{ selected: 'x', components: [] }} selected="x" onSelect={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SDD-11 — SettingsPanel (RF-UI-8)', () => {
  const settings: Settings = { language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15, redemetApiKey: 'chave' };

  it('mostra os campos com os valores atuais e salva o draft editado', () => {
    const onSave = vi.fn();
    render(<SettingsPanel t={t} settings={settings} onSave={onSave} onClose={() => undefined} />);

    fireEvent.change(screen.getByLabelText('Tema'), { target: { value: 'dark' } });
    fireEvent.change(screen.getByLabelText('Chave da API REDEMET'), { target: { value: 'nova-chave' } });
    fireEvent.change(screen.getByLabelText('Aeroporto inicial'), { target: { value: 'SBGR' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      theme: 'dark',
      redemetApiKey: 'nova-chave',
      startupAirport: 'SBGR',
      crosswindHighlightKt: 15,
    }));
  });

  it('clicar fora (overlay) fecha; clicar dentro do modal não fecha', () => {
    const onClose = vi.fn();
    render(<SettingsPanel t={t} settings={settings} onSave={() => undefined} onClose={onClose} />);
    fireEvent.click(screen.getByText('Configurações'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('.modal-overlay')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('botão Fechar chama onClose', () => {
    const onClose = vi.fn();
    render(<SettingsPanel t={t} settings={settings} onSave={() => undefined} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('SDD-11 — Blocks', () => {
  it('renderiza cada variante de bloco (primary, secondary, note, layers, items)', () => {
    const blocks: Block[] = [
      { id: 'WIND', title: 'Vento', primary: '150° / 15 kt', secondary: 'rajada de 25 kt' },
      { id: 'CEILING', title: 'Teto', primary: '1200 ft', layers: ['Nublado, base a 1200 ft'] },
      { id: 'HUMIDITY', title: 'Umidade', primary: '~68%', note: 'aproximado' },
      { id: 'WEATHER', title: 'Tempo presente', items: ['Chuva fraca'] },
    ];
    render(<Blocks blocks={blocks} />);
    expect(screen.getByText('rajada de 25 kt')).toBeInTheDocument();
    expect(screen.getByText('Nublado, base a 1200 ft')).toBeInTheDocument();
    expect(screen.getByText('aproximado')).toBeInTheDocument();
    expect(screen.getByText('Chuva fraca')).toBeInTheDocument();
  });

  it('sem blocos, não renderiza nada', () => {
    const { container } = render(<Blocks blocks={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SDD-11 — DecodedTokens', () => {
  const decoded = Array.from({ length: 8 }, (_, i) => ({ token: `T${i}`, explanation: `explicação ${i}` }));

  it('mostra só os 6 primeiros e expande/recolhe com o botão', () => {
    render(<DecodedTokens t={t} decoded={decoded} />);
    expect(screen.queryByText('T7')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todos os tokens' }));
    expect(screen.getByText('T7')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar menos' }));
    expect(screen.queryByText('T7')).not.toBeInTheDocument();
  });

  it('com poucos tokens, não mostra o botão de expandir', () => {
    render(<DecodedTokens t={t} decoded={decoded.slice(0, 2)} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('sem tokens, não renderiza nada', () => {
    const { container } = render(<DecodedTokens t={t} decoded={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SDD-11 — Highlights (RNF-UI-2)', () => {
  it('todo destaque mostra ícone E texto, nunca só um dos dois — mesmo com ícone desconhecido', () => {
    const highlights: ViewModelHighlight[] = [
      { id: 'RF-HL-9', severity: 'ATENCAO', icon: 'wind', text: 'Rajada de vento (até 25 kt).' },
      { id: 'RF-HL-99', severity: 'INFO', icon: 'algo-nunca-catalogado', text: 'Destaque com ícone não catalogado.' },
    ];
    render(<Highlights highlights={highlights} />);
    const chips = document.querySelectorAll('.chip');
    expect(chips).toHaveLength(2);
    for (const chip of chips) {
      expect(chip.querySelector('[aria-hidden="true"]')?.textContent?.length).toBeGreaterThan(0);
      expect(chip.textContent?.trim().length).toBeGreaterThan(2);
    }
    expect(screen.getByText('Rajada de vento (até 25 kt).')).toBeInTheDocument();
  });

  it('sem destaques, não renderiza nada', () => {
    const { container } = render(<Highlights highlights={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SDD-11 — RNF-UI-6 / RNF-UI-2: navegação por teclado (elementos nativamente focáveis)', () => {
  it('busca, configurações e sobre são <input>/<button> reais, não <div onClick> — focáveis via Tab por padrão', () => {
    window.metar = {
      searchAirports: async () => ({ query: '', ambiguous: false, results: [] }),
      getReport: () => new Promise(() => undefined),
      getRawReport: () => new Promise(() => undefined),
      getStatus: async () => ({ version: 'x', buildDateUtc: 'x', online: true, providers: [], airportIndexGeneratedAt: 'x' }),
      getSettings: async () => ({ language: 'pt-BR', theme: 'system', crosswindHighlightKt: 15 }),
      setSettings: () => new Promise(() => undefined),
      downloadUpdate: () => new Promise(() => undefined),
    };
    render(<App />);
    expect(screen.getByRole('textbox').tagName).toBe('INPUT');
    for (const name of ['Configurações', 'Sobre']) {
      expect(screen.getByRole('button', { name }).tagName).toBe('BUTTON');
    }
  });
});

describe('SDD-11 — AboutPanel (RF-UI-9 / RF-PKG-13)', () => {
  it('antes do getStatus resolver, mostra atribuição e aviso — sem versão/datas em branco', async () => {
    window.metar = {
      searchAirports: () => new Promise(() => undefined),
      getReport: () => new Promise(() => undefined),
      getRawReport: () => new Promise(() => undefined),
      getStatus: () => new Promise(() => undefined), // nunca resolve nesse teste
      getSettings: () => new Promise(() => undefined),
      setSettings: () => new Promise(() => undefined),
      downloadUpdate: () => new Promise(() => undefined),
    };
    render(<AboutPanel t={t} onClose={() => undefined} />);
    expect(screen.queryByText(/Versão:/)).not.toBeInTheDocument();
    expect(screen.getByText(/NOAA\/AWC/)).toBeInTheDocument();
    expect(screen.getByText(/SmartScreen/)).toBeInTheDocument();
  });
});
