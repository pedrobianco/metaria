import { useState } from 'react';
import type { DecodedToken } from '@metar/desktop/shared';
import type { Strings } from '../i18n/index.ts';

const VISIBLE_COUNT = 6;

export default function DecodedTokens({ t, decoded }: { t: Strings; decoded: DecodedToken[] }) {
  const [expanded, setExpanded] = useState(false);
  if (decoded.length === 0) return null;
  const visible = expanded ? decoded : decoded.slice(0, VISIBLE_COUNT);

  return (
    <div className="card">
      <p className="metric-label">{t.decodedTitle}</p>
      <div className="decoded-list">
        {visible.map((d, i) => (
          <div className="decoded-row" key={i}>
            <span className="decoded-token">{d.token}</span>
            <span className="muted">{d.explanation}</span>
          </div>
        ))}
      </div>
      {decoded.length > VISIBLE_COUNT && (
        <button onClick={() => setExpanded((v) => !v)}>{expanded ? t.showFewerTokens : t.showAllTokens}</button>
      )}
    </div>
  );
}
