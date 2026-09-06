/** SDD-11 — o renderer só enxerga este arquivo (mais `desktop/src/shared`); nunca o domínio. */

export type Severity = 'INFO' | 'ATENCAO' | 'DESTAQUE';

export interface ViewModelHighlight {
  id: string;
  severity: Severity;
  icon: string;
  text: string;
}

export type Block =
  | { id: 'WIND'; title: string; primary: string; secondary?: string; note?: string }
  | { id: 'VISIBILITY'; title: string; primary: string; secondary?: string; note?: string }
  | { id: 'CEILING'; title: string; primary: string; layers: string[] }
  | { id: 'TEMPERATURE'; title: string; primary: string; secondary?: string }
  | { id: 'HUMIDITY'; title: string; primary: string; note: string }
  | { id: 'PRESSURE'; title: string; primary: string; secondary: string }
  | { id: 'WEATHER'; title: string; items: string[] }
  | { id: 'SUPPLEMENTARY'; title: string; items: string[] }
  | { id: 'TREND'; title: string; items: string[] };

export interface RunwayComponentView {
  ident: string;
  headwindLabel: 'proa' | 'cauda';
  headwindKt: number;
  crosswindKt: number;
  crosswindSide: 'esquerda' | 'direita';
  indeterminateVrb: boolean;
  gustLine?: string;
  variationLine?: string;
}

export interface RunwayPanel {
  selected: string;
  suggestedIdent?: string;
  components: RunwayComponentView[];
}

export interface DecodedToken {
  token: string;
  explanation: string;
}

export interface WeatherViewModel {
  header: {
    icao: string;
    name: string;
    city?: string;
    country: string;
    observedLabel: string;
    ageLabel: string;
    stale: boolean;
    badges: ('AUTO' | 'COR' | 'SPECI' | 'NIL')[];
    raw: string;
  };
  highlights: ViewModelHighlight[];
  blocks: Block[];
  runway: RunwayPanel | null;
  decoded: DecodedToken[];
  attribution: string[];
  disclaimer: string;
}
