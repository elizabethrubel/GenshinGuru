import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Cloud,
  Code2,
  Copy,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import type { AppSettings } from '../types/genshin';
import { DEFAULT_SPREADSHEET_ID } from '../services/sheetsApi';
import { buildAppsScriptCode } from '../services/appsScriptTemplate';

interface SettingsModalProps {
  settings: AppSettings;
  rosterCount: number;
  isSyncing: boolean;
  syncError: string | null;
  onSaveAndSync: (nextSettings: AppSettings) => Promise<void>;
  onSaveOnly: (nextSettings: AppSettings) => void;
  onImportPastedRoster: (rawText: string) => void;
  onResetSnapshot: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  rosterCount,
  isSyncing,
  syncError,
  onSaveAndSync,
  onSaveOnly,
  onImportPastedRoster,
  onResetSnapshot,
  onClose,
}: SettingsModalProps) {
  const [spreadsheetId, setSpreadsheetId] = useState(
    settings.spreadsheetId || DEFAULT_SPREADSHEET_ID
  );
  const [appsScriptUrl, setAppsScriptUrl] = useState(
    settings.appsScriptUrl || ''
  );
  const [appsScriptSecret, setAppsScriptSecret] = useState(
    settings.appsScriptSecret || ''
  );
  const [sheetsApiKey, setSheetsApiKey] = useState(settings.sheetsApiKey);
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey);
  const [pastedRows, setPastedRows] = useState('');

  const [showSetupGuide, setShowSetupGuide] = useState(
    !settings.appsScriptUrl
  );
  const [showScriptPreview, setShowScriptPreview] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showFallbackOptions, setShowFallbackOptions] = useState(false);

  const generatedScript = useMemo(
    () => buildAppsScriptCode(appsScriptSecret),
    [appsScriptSecret]
  );

  const buildNextSettings = (): AppSettings => ({
    ...settings,
    spreadsheetId: spreadsheetId.trim() || DEFAULT_SPREADSHEET_ID,
    appsScriptUrl: appsScriptUrl.trim(),
    appsScriptSecret: appsScriptSecret.trim(),
    sheetsApiKey: sheetsApiKey.trim(),
    geminiApiKey: geminiApiKey.trim(),
  });

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(generatedScript);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2400);
    } catch {
      setShowScriptPreview(true);
    }
  };

  const hasBridge = Boolean(appsScriptUrl.trim());

  return (
    <div
      className="overlay-backdrop centered"
      role="dialog"
      aria-modal="true"
      aria-label="Sync and API Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel settings-modal-panel">
        <div className="drawer-header">
          <div>
            <h3 className="drawer-title">Google Sheet Sync &amp; Settings</h3>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
              {settings.dataSource === 'live-sheets' && settings.lastSyncedAt
                ? `Synced ${rosterCount} characters · ${new Date(
                    settings.lastSyncedAt
                  ).toLocaleString()}`
                : settings.dataSource === 'local-edits'
                  ? `Using ${rosterCount} characters with unsynced local edits`
                  : `Using bundled snapshot (${rosterCount} characters)`}
            </div>
          </div>
          <button
            type="button"
            className="ghost-action"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Primary Section: Two-Way Apps Script Bridge */}
          <div className="sync-section-card">
            <div className="sync-section-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Cloud
                  size={15}
                  style={{
                    color: hasBridge ? 'var(--ok)' : 'var(--gold-bright)',
                  }}
                />
                <span className="field-label" style={{ fontSize: 13.5 }}>
                  Two-Way Google Sheet Sync (Read &amp; Write)
                </span>
              </div>
              <span
                className={`sync-badge ${hasBridge ? 'connected' : 'setup'}`}
              >
                {hasBridge ? 'Write Enabled' : '2-Min Setup'}
              </span>
            </div>

            <p className="field-help" style={{ margin: 0 }}>
              Connect a Google Apps Script Web App inside your{' '}
              <strong>Genshin Roster</strong> sheet to add, edit, and delete
              characters right from this website — even while your sheet stays
              private.
            </p>

            <div className="field-group">
              <label htmlFor="input-apps-script-url" className="field-label">
                Apps Script Web App URL
              </label>
              <input
                id="input-apps-script-url"
                type="url"
                className="field-input"
                value={appsScriptUrl}
                onChange={(e) => setAppsScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/…/exec"
              />
            </div>

            <div className="field-group">
              <label htmlFor="input-apps-script-secret" className="field-label">
                Edit Passcode (Optional — Recommended)
              </label>
              <input
                id="input-apps-script-secret"
                type="password"
                className="field-input"
                value={appsScriptSecret}
                onChange={(e) => setAppsScriptSecret(e.target.value)}
                placeholder="Pick any short passcode (automatically embedded in the script below)"
              />
              <span className="field-help">
                Prevents anyone else from writing to your sheet. Set this before
                copying the script below.
              </span>
            </div>

            {/* Collapsible 2-minute setup guide */}
            <div className="setup-guide-box">
              <button
                type="button"
                className="setup-guide-toggle"
                onClick={() => setShowSetupGuide((v) => !v)}
              >
                <span>
                  {showSetupGuide
                    ? 'Hide one-time Apps Script setup steps'
                    : 'Show one-time Apps Script setup steps'}
                </span>
                {showSetupGuide ? (
                  <ChevronUp size={14} />
                ) : (
                  <ChevronDown size={14} />
                )}
              </button>

              {showSetupGuide && (
                <div className="setup-guide-body">
                  <ol className="setup-steps-list">
                    <li>
                      <a
                        href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-gold-link"
                      >
                        Open your Genshin Roster Sheet{' '}
                        <ExternalLink size={11} />
                      </a>{' '}
                      and click{' '}
                      <strong>Extensions → Apps Script</strong>.
                    </li>
                    <li>
                      Copy the bridge script below, replace everything in{' '}
                      <code>Code.gs</code>, and click <strong>Save</strong>.
                    </li>
                    <li>
                      Click <strong>Deploy → New deployment</strong> → gear icon
                      → <strong>Web app</strong>.
                    </li>
                    <li>
                      Set <strong>Execute as: Me</strong> and{' '}
                      <strong>Who has access: Anyone</strong>, click{' '}
                      <strong>Deploy</strong>, authorize once, and paste the{' '}
                      <code>/exec</code> URL above.
                    </li>
                  </ol>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-subtle"
                      onClick={() => void handleCopyScript()}
                    >
                      {copiedScript ? (
                        <>
                          <Check size={13} style={{ color: 'var(--ok)' }} />
                          Copied Apps Script!
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          Copy Apps Script Code
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="ghost-action"
                      onClick={() => setShowScriptPreview((v) => !v)}
                    >
                      <Code2 size={13} />
                      {showScriptPreview ? 'Hide Code' : 'Preview Code'}
                    </button>
                  </div>

                  {showScriptPreview && (
                    <pre className="script-code-preview">
                      <code>{generatedScript}</code>
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>

          {syncError && <div className="note-line danger">{syncError}</div>}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-modal-sync"
              type="button"
              className="btn-primary"
              disabled={isSyncing}
              onClick={() => void onSaveAndSync(buildNextSettings())}
            >
              <RefreshCw size={13} className={isSyncing ? 'spin' : ''} />
              {isSyncing
                ? 'Syncing with Sheet…'
                : hasBridge
                  ? 'Save & Sync via Apps Script'
                  : 'Refresh from Google Sheet'}
            </button>
            <button
              type="button"
              className="btn-subtle"
              onClick={onResetSnapshot}
            >
              <RotateCcw size={13} />
              Reset Snapshot
            </button>
          </div>

          <hr className="hairline" />

          {/* Secondary / Read-Only Fallback & Paste Options */}
          <button
            type="button"
            className="setup-guide-toggle"
            style={{ padding: '4px 0' }}
            onClick={() => setShowFallbackOptions((v) => !v)}
          >
            <span>
              Read-Only Sync, Quick Paste &amp; Gemini API Key
            </span>
            {showFallbackOptions ? (
              <ChevronUp size={14} />
            ) : (
              <ChevronDown size={14} />
            )}
          </button>

          {showFallbackOptions && (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div className="field-group">
                <label htmlFor="input-sheet-id" className="field-label">
                  Google Spreadsheet ID
                </label>
                <input
                  id="input-sheet-id"
                  type="text"
                  className="field-input"
                  value={spreadsheetId}
                  onChange={(e) => setSpreadsheetId(e.target.value)}
                />
                <span className="field-help">
                  Used for the direct sheet link and read-only fallback when no
                  Apps Script URL is set.
                </span>
              </div>

              <div className="field-group">
                <label htmlFor="input-sheets-key" className="field-label">
                  Google Sheets API v4 Key (Optional — Read-Only)
                </label>
                <input
                  id="input-sheets-key"
                  type="password"
                  className="field-input"
                  value={sheetsApiKey}
                  onChange={(e) => setSheetsApiKey(e.target.value)}
                  placeholder="AIzaSy… (not needed if using Apps Script above)"
                />
              </div>

              <div className="field-group">
                <label htmlFor="input-paste-roster" className="field-label">
                  Quick Paste Roster Rows
                </label>
                <textarea
                  id="input-paste-roster"
                  className="field-input"
                  rows={3}
                  value={pastedRows}
                  onChange={(e) => setPastedRows(e.target.value)}
                  placeholder="Select all rows in 'All Characters' (Ctrl/Cmd+A, Ctrl/Cmd+C) and paste here…"
                  style={{ resize: 'vertical' }}
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span className="field-help">
                    Imports pasted rows into this browser immediately.
                  </span>
                  <button
                    type="button"
                    className="btn-subtle"
                    disabled={!pastedRows.trim()}
                    onClick={() => {
                      onImportPastedRoster(pastedRows);
                      setPastedRows('');
                    }}
                  >
                    <ClipboardPaste size={13} />
                    Apply Pasted Roster
                  </button>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="input-gemini-key" className="field-label">
                  Optional: Gemini API Key
                </label>
                <input
                  id="input-gemini-key"
                  type="password"
                  className="field-input"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="AIzaSy… (optional for freeform boss queries)"
                />
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 4,
            }}
          >
            <button type="button" className="ghost-action" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onSaveOnly(buildNextSettings());
                onClose();
              }}
            >
              <CheckCircle2 size={13} />
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
