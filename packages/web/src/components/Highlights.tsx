import type { ViewModelHighlight } from '@metar/desktop/shared';

const SEVERITY_CLASS: Record<ViewModelHighlight['severity'], string> = {
  DESTAQUE: 'sev-destaque',
  ATENCAO: 'sev-atencao',
  INFO: 'sev-info',
};

export default function Highlights({ highlights }: { highlights: ViewModelHighlight[] }) {
  if (highlights.length === 0) return null;
  return (
    <div className="highlights">
      {highlights.map((h) => (
        <span key={h.id} className={`chip ${SEVERITY_CLASS[h.severity]}`}>
          {h.text}
        </span>
      ))}
    </div>
  );
}
