import type {
  AppSettings,
  Character,
  RegionalPreset,
  SavedAbyssPair,
  SavedTeam,
} from '../types/genshin';
import { getCharacterPortrait } from '../data/characterPortraits';
import { DEFAULT_SPREADSHEET_ID } from './sheetsApi';

const SETTINGS_KEY = 'genshin_guru_settings_v1';
const SAVED_TEAMS_KEY = 'genshin_guru_saved_teams_v1';
const SAVED_ABYSS_KEY = 'genshin_guru_saved_abyss_v1';
const CACHED_ROSTER_KEY = 'genshin_guru_roster_cache_v1';
const CACHED_PRESETS_KEY = 'genshin_guru_presets_cache_v1';

export function loadSettings(): AppSettings {
  const envSheetId =
    (import.meta.env.VITE_SPREADSHEET_ID as string | undefined) ||
    DEFAULT_SPREADSHEET_ID;
  const envSheetsKey =
    (import.meta.env.VITE_GOOGLE_SHEETS_API_KEY as string | undefined) || '';
  const envAppsScriptUrl =
    (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined) || '';
  const envAppsScriptSecret =
    (import.meta.env.VITE_APPS_SCRIPT_SECRET as string | undefined) || '';
  const envGeminiKey =
    (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '';

  const defaults: AppSettings = {
    spreadsheetId: envSheetId,
    sheetsApiKey: envSheetsKey,
    appsScriptUrl: envAppsScriptUrl,
    appsScriptSecret: envAppsScriptSecret,
    geminiApiKey: envGeminiKey,
    lastSyncedAt: null,
    dataSource: 'snapshot',
  };

  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaults,
      ...parsed,
      spreadsheetId: parsed.spreadsheetId || defaults.spreadsheetId,
      sheetsApiKey: parsed.sheetsApiKey ?? defaults.sheetsApiKey,
      appsScriptUrl: parsed.appsScriptUrl ?? defaults.appsScriptUrl,
      appsScriptSecret: parsed.appsScriptSecret ?? defaults.appsScriptSecret,
      geminiApiKey: parsed.geminiApiKey ?? defaults.geminiApiKey,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCachedRoster(): Character[] | null {
  try {
    const raw = localStorage.getItem(CACHED_ROSTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((c: Character) => ({
      ...c,
      imageUrl: c.imageUrl || getCharacterPortrait(c.id)?.url,
    }));
  } catch {
    return null;
  }
}

export function saveCachedRoster(roster: Character[]): void {
  try {
    // Omit bundled base64 portrait data URIs to keep localStorage lightweight
    const compact = roster.map((c) => {
      const bundled = getCharacterPortrait(c.id)?.url;
      if (c.imageUrl && c.imageUrl === bundled) {
        const { imageUrl: _omitted, ...rest } = c;
        return rest;
      }
      return c;
    });
    localStorage.setItem(CACHED_ROSTER_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCachedRoster(): void {
  try {
    localStorage.removeItem(CACHED_ROSTER_KEY);
  } catch {
    // ignore
  }
}

export function loadCachedPresets(): RegionalPreset[] | null {
  try {
    const raw = localStorage.getItem(CACHED_PRESETS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCachedPresets(presets: RegionalPreset[]): void {
  try {
    localStorage.setItem(CACHED_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export function clearCachedPresets(): void {
  try {
    localStorage.removeItem(CACHED_PRESETS_KEY);
  } catch {
    // ignore
  }
}

export function loadSavedTeams(): SavedTeam[] {
  try {
    const raw = localStorage.getItem(SAVED_TEAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedTeams(teams: SavedTeam[]): void {
  try {
    localStorage.setItem(SAVED_TEAMS_KEY, JSON.stringify(teams));
  } catch {
    // ignore
  }
}

export function loadSavedAbyssPairs(): SavedAbyssPair[] {
  try {
    const raw = localStorage.getItem(SAVED_ABYSS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedAbyssPairs(pairs: SavedAbyssPair[]): void {
  try {
    localStorage.setItem(SAVED_ABYSS_KEY, JSON.stringify(pairs));
  } catch {
    // ignore
  }
}

const STYGIAN_EXALTED_KEY = 'genshin_guru_stygian_exalted_v1';

export function loadStygianExaltedIds(fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(STYGIAN_EXALTED_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export function saveStygianExaltedIds(ids: string[]): void {
  try {
    localStorage.setItem(STYGIAN_EXALTED_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}
