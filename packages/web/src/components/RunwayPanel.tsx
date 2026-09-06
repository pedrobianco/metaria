import type { RunwayPanel as RunwayPanelModel } from '@metar/desktop/shared';
import type { Strings } from '../i18n/index.ts';

interface Props {
  t: Strings;
  panel: RunwayPanelModel;
  selected: string;
  onSelect: (ident: string) => void;
}

export default function RunwayPanel({ t, panel, selected, onSelect }: Props) {
  const active = panel.components.find((c) => c.ident === selected) ?? panel.components[0];
  if (active === undefined) return null;

  return (
    <div className="card runway-card">
      <div className="runway-header">
        <p className="metric-label">{t.runwayPanel}</p>
        <div className="runway-tabs">
          {panel.components.map((c) => (
            <button key={c.ident} className={c.ident === selected ? 'active' : ''} onClick={() => onSelect(c.ident)}>
              {c.ident}
              {c.ident === panel.suggestedIdent ? ` (${t.suggested})` : ''}
            </button>
          ))}
        </div>
      </div>

      {active.indeterminateVrb ? (
        <p>
          {t.vrbWorstCase}: {t.crosswind} {active.crosswindKt} kt
        </p>
      ) : (
        <>
          <p>
            {active.headwindLabel === 'proa' ? t.headwind : t.tailwind} {active.headwindKt} kt
          </p>
          <p>
            {t.crosswind} {t.crosswindSideOf(active.crosswindKt, active.crosswindSide === 'esquerda' ? t.left : t.right)}
          </p>
        </>
      )}
      {active.gustLine !== undefined && <p className="muted">{active.gustLine}</p>}
      {active.variationLine !== undefined && <p className="muted">{active.variationLine}</p>}
    </div>
  );
}
