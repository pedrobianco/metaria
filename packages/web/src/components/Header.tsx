import { useState } from 'react';
import type { GetReportResult, WeatherViewModel } from '@metar/desktop/shared';
import type { Strings } from '../i18n/index.ts';

interface Props {
  t: Strings;
  vm: WeatherViewModel;
  meta: GetReportResult['meta'];
  onRefresh: () => void;
}

export default function Header({ t, vm, meta, onRefresh }: Props) {
  const [copied, setCopied] = useState(false);

  function copyRaw() {
    void navigator.clipboard.writeText(vm.header.raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="card header-card">
      <div className="header-row">
        <div>
          <p className="header-title">
            {vm.header.icao} · {vm.header.name}
          </p>
          <p className="muted">
            {vm.header.city !== undefined ? `${vm.header.city}, ` : ''}
            {vm.header.country}
          </p>
        </div>
        <div className="header-meta">
          <p className="muted">{vm.header.observedLabel}</p>
          <p className={vm.header.stale ? 'stale' : 'muted'}>{vm.header.ageLabel}</p>
        </div>
      </div>

      {vm.header.badges.length > 0 && (
        <div className="badges">
          {vm.header.badges.map((b) => (
            <span key={b} className="badge">
              {b}
            </span>
          ))}
        </div>
      )}

      <div className="source-row">
        <span className="muted">
          {meta.provider}
          {meta.fromCache ? ` (${t.fromCache})` : ''}
          {meta.offline ? ` · ${t.offline}` : ''}
        </span>
        <button onClick={onRefresh}>{t.refresh}</button>
      </div>

      <details className="raw-details">
        <summary>{t.rawMetar}</summary>
        <p className="raw-text">{vm.header.raw}</p>
        <button onClick={copyRaw}>{copied ? t.copied : t.copyRaw}</button>
      </details>
    </div>
  );
}
