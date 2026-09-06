import type { ViewModelHighlight } from '@metar/desktop/shared';

const SEVERITY_CLASS: Record<ViewModelHighlight['severity'], string> = {
  DESTAQUE: 'sev-destaque',
  ATENCAO: 'sev-atencao',
  INFO: 'sev-info',
};

/**
 * RNF-UI-2 — todo destaque tem ícone E texto, nunca só um dos dois. Glifo Unicode simples: sem
 * fonte de ícone nem SVG externo (RNF-UI-5 proíbe CDN; a CSP do renderer já bloqueia).
 */
const ICON_GLYPH: Record<string, string> = {
  visibility: '👁',
  'visibility-off': '🌫',
  cloud: '☁',
  'cloud-info': '☁',
  storm: '⛈',
  'cloud-storm': '⛈',
  rain: '🌧',
  snowflake: '❄',
  wind: '💨',
  'wind-crosswind': '💨',
  'wind-tailwind': '💨',
  'wind-shear': '💨',
  'eye-off': '🌫',
  clock: '🕐',
  robot: '🤖',
  edit: '✎',
  'question-mark': '❓',
  'alert-triangle': '⚠',
};
const DEFAULT_GLYPH = 'ℹ';

export default function Highlights({ highlights }: { highlights: ViewModelHighlight[] }) {
  if (highlights.length === 0) return null;
  return (
    <div className="highlights">
      {highlights.map((h) => (
        <span key={h.id} className={`chip ${SEVERITY_CLASS[h.severity]}`}>
          <span aria-hidden="true">{ICON_GLYPH[h.icon] ?? DEFAULT_GLYPH}</span> {h.text}
        </span>
      ))}
    </div>
  );
}
