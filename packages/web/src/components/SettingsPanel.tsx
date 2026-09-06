import { useState } from 'react';
import type { Settings } from '@metar/desktop/shared';
import { strings as t } from '../strings.ts';

interface Props {
  settings: Settings;
  onSave: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

export default function SettingsPanel({ settings, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(settings);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t.settings}</h2>

        <label>
          {t.settingsTheme}
          <select value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value as Settings['theme'] })}>
            <option value="system">{t.settingsThemeSystem}</option>
            <option value="light">{t.settingsThemeLight}</option>
            <option value="dark">{t.settingsThemeDark}</option>
          </select>
        </label>

        <label>
          {t.settingsRedemetKey}
          <input
            type="password"
            value={draft.redemetApiKey ?? ''}
            onChange={(e) => setDraft({ ...draft, redemetApiKey: e.target.value })}
          />
        </label>

        <label>
          {t.settingsCrosswind}
          <input
            type="number"
            value={draft.crosswindHighlightKt}
            onChange={(e) => setDraft({ ...draft, crosswindHighlightKt: Number(e.target.value) })}
          />
        </label>

        <label>
          {t.settingsStartupAirport}
          <input
            type="text"
            value={draft.startupAirport ?? ''}
            onChange={(e) => setDraft({ ...draft, startupAirport: e.target.value })}
          />
        </label>

        <div className="modal-actions">
          <button onClick={onClose}>{t.close}</button>
          <button onClick={() => onSave(draft)}>{t.settingsSave}</button>
        </div>
      </div>
    </div>
  );
}
