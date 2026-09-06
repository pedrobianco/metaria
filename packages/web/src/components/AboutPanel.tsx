import { useEffect, useState } from 'react';
import type { AppStatus } from '@metar/desktop/shared';
import { strings as t } from '../strings.ts';

export default function AboutPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<AppStatus | undefined>(undefined);

  useEffect(() => {
    window.metar.getStatus().then(setStatus).catch(() => undefined);
  }, []);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t.about} — Metaria</h2>
        {status !== undefined && (
          <>
            <p>
              {t.aboutVersion}: {status.version}
            </p>
            <p>
              {t.aboutIndexDate}: {status.airportIndexGeneratedAt}
            </p>
          </>
        )}
        <p>{t.aboutAttribution}: NOAA/AWC, DECEA/REDEMET, OurAirports</p>
        <p className="muted">{t.aboutScope}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t.close}</button>
        </div>
      </div>
    </div>
  );
}
