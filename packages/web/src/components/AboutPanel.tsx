import { useEffect, useState } from 'react';
import type { AppStatus } from '@metar/desktop/shared';
import type { Strings } from '../i18n/index.ts';

export default function AboutPanel({ t, onClose }: { t: Strings; onClose: () => void }) {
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
              {t.aboutBuildDate}: {status.buildDateUtc}
            </p>
            <p>
              {t.aboutIndexDate}: {status.airportIndexGeneratedAt}
            </p>
          </>
        )}
        <p>{t.aboutAttribution}: NOAA/AWC, DECEA/REDEMET, OurAirports</p>
        <p className="muted">{t.aboutScope}</p>
        <p className="muted">{t.aboutSmartScreen}</p>
        <p className="muted about-developer">{t.aboutDeveloper}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t.close}</button>
        </div>
      </div>
    </div>
  );
}
