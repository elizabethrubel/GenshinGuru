import type {
  Character,
  CharacterInput,
  ElementType,
  MechanicTag,
  RegionalPreset,
  WeaponType,
} from '../types/genshin';
import { getCharacterPortrait } from '../data/characterPortraits';

export const DEFAULT_SPREADSHEET_ID =
  '1e6rLtgtdnxARNx76t5mc0kJRcjXyKbEVntzV-rSIK74';

const VALID_ELEMENTS: ElementType[] = [
  'Cryo',
  'Electro',
  'Pyro',
  'Geo',
  'Dendro',
  'Hydro',
  'Anemo',
];

const VALID_WEAPONS: WeaponType[] = [
  'Sword',
  'Polearm',
  'Bow',
  'Catalyst',
  'Claymore',
];

export function slugifyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseElement(raw: string): ElementType {
  const cleaned = raw.trim().toLowerCase();
  const match = VALID_ELEMENTS.find((el) => el.toLowerCase() === cleaned);
  return match ?? 'Anemo';
}

function parseWeapon(raw: string): WeaponType {
  const cleaned = raw.trim().toLowerCase();
  const match = VALID_WEAPONS.find((w) => w.toLowerCase() === cleaned);
  return match ?? 'Sword';
}

function parseRarity(raw: string): 4 | 5 {
  return raw.includes('5') ? 5 : 4;
}

export function extractMechanicTags(
  specialMechanic: string,
  role: string
): MechanicTag[] {
  const text = `${specialMechanic} ${role}`.toLowerCase();
  const tags: MechanicTag[] = [];

  if (text.includes('stellar-conduct') || text.includes('stellar conduct')) {
    tags.push('stellar-conduct');
  }
  if (text.includes('stellar glimmer') || text.includes('stellar-conduct')) {
    tags.push('stellar-glimmer');
  }
  if (text.includes('lunar-charged') || text.includes('lunar charged')) {
    tags.push('lunar-charged');
  }
  if (text.includes('lunar-bloom') || text.includes('lunar bloom')) {
    tags.push('lunar-bloom');
  }
  if (
    text.includes('lunar-crystallize') ||
    text.includes('lunar crystallize')
  ) {
    tags.push('lunar-crystallize');
  }
  if (text.includes('moonsign') || text.includes('lunar enabler')) {
    tags.push('moonsign');
  }
  if (text.includes('nightsoul')) {
    tags.push('nightsoul');
  }
  if (text.includes('arkhe') || text.includes('ousia')) {
    tags.push('arkhe-ousia');
  }
  if (text.includes('hexerei')) {
    tags.push('hexerei');
  }
  if (text.includes('overloaded specialist')) {
    tags.push('overloaded-specialist');
  }

  if (tags.length === 0) {
    tags.push('standard');
  }
  return Array.from(new Set(tags));
}

export function parseDelimitedText(text: string): string[][] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  // Detect tab-separated paste directly from Google Sheets
  const firstLine = trimmed.split(/\r?\n/)[0] ?? '';
  if (firstLine.includes('\t')) {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.split('\t').map((cell) => cell.trim()));
  }

  // RFC-4180 CSV parser
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const next = trimmed[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some(Boolean)) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseCharactersFromRows(rows: string[][]): Character[] {
  if (!rows || rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (names: string[], fallbackIndex: number) => {
    for (const n of names) {
      const idx = header.findIndex((h) => h.includes(n));
      if (idx !== -1) return idx;
    }
    return fallbackIndex;
  };

  const nameIdx = col(['character', 'name'], 0);
  const levelIdx = col(['level', 'lv'], 1);
  const typeIdx = col(['type', 'element'], 2);
  const healerIdx = col(['healer'], 3);
  const constIdx = col(['constellation'], 4);
  const rarityIdx = col(['rarity'], 5);
  const weaponIdx = col(['weapon'], 6);
  const roleIdx = col(['role'], 7);
  const mechIdx = col(['special mechanic', 'archetype', 'mechanic'], 8);
  const imgIdx = header.findIndex(
    (h) => h.includes('image') || h.includes('portrait') || h.includes('avatar')
  );

  const characters: Character[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rawName = (row[nameIdx] ?? '').trim();
    if (!rawName) continue;

    const levelNum = Number.parseInt((row[levelIdx] ?? '1').trim(), 10);
    const level = Number.isFinite(levelNum) ? levelNum : 1;
    const element = parseElement(row[typeIdx] ?? '');
    const role = (row[roleIdx] ?? 'Support').trim() || 'Support';
    const specialMechanic = (row[mechIdx] ?? 'Standard').trim() || 'Standard';
    const healerRaw = (row[healerIdx] ?? '').trim().toLowerCase();
    const isHealer =
      healerRaw === 'yes' ||
      healerRaw === 'true' ||
      role.toLowerCase().includes('healer');
    const constellationsRaw = (row[constIdx] ?? '').trim();
    const sheetImageUrl =
      imgIdx !== -1 && row[imgIdx]?.trim() ? row[imgIdx].trim() : undefined;

    characters.push(
      buildCharacterFromInput({
        name: rawName,
        level,
        element,
        isHealer,
        constellationsRaw,
        rarity: parseRarity(row[rarityIdx] ?? '4★'),
        weapon: parseWeapon(row[weaponIdx] ?? 'Sword'),
        role,
        specialMechanic,
        imageUrl: sheetImageUrl,
      })
    );
  }

  return characters;
}

export function buildCharacterFromInput(input: CharacterInput): Character {
  const name = input.name.trim();
  const level = Math.min(
    90,
    Math.max(1, Number.isFinite(input.level) ? Math.round(input.level) : 1)
  );
  const role = input.role.trim() || 'Support';
  const specialMechanic = input.specialMechanic.trim() || 'Standard';
  const roleLower = role.toLowerCase();
  const mechLower = specialMechanic.toLowerCase();

  const isHealer = Boolean(input.isHealer) || roleLower.includes('healer');
  const isShielder =
    roleLower.includes('shielder') ||
    mechLower.includes('shield') ||
    mechLower.includes('mitigation');

  const constellationsRaw = input.constellationsRaw.trim();
  const constellations = constellationsRaw
    ? constellationsRaw
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  const mechanicTags = extractMechanicTags(specialMechanic, role);
  const moonsignLevel = mechanicTags.includes('moonsign') ? 1 : 0;

  const isOnField =
    roleLower.includes('on-field') ||
    roleLower.includes('main dps') ||
    roleLower.includes('driver') ||
    roleLower.includes('plunge dps') ||
    roleLower.includes('physical dps');
  const isOffField =
    roleLower.includes('off-field') || roleLower.includes('sub-dps');
  const isSupport =
    roleLower.includes('support') ||
    isHealer ||
    isShielder ||
    roleLower.includes('buffer');

  const id = slugifyName(name);
  const customImage = input.imageUrl?.trim() || undefined;
  const imageUrl = customImage ?? getCharacterPortrait(id)?.url;

  return {
    id,
    name,
    level,
    element: input.element,
    isHealer,
    isShielder,
    constellations,
    constellationsRaw,
    rarity: input.rarity === 5 ? 5 : 4,
    weapon: input.weapon,
    role,
    specialMechanic,
    mechanicTags,
    moonsignLevel,
    isOnField,
    isOffField,
    isSupport,
    imageUrl,
  };
}

export function characterToInput(c: Character): CharacterInput {
  const bundledPortrait = getCharacterPortrait(c.id)?.url;
  const customImageUrl =
    c.imageUrl && c.imageUrl !== bundledPortrait ? c.imageUrl : '';
  return {
    name: c.name,
    level: c.level,
    element: c.element,
    isHealer: c.isHealer,
    constellationsRaw: c.constellationsRaw,
    rarity: c.rarity,
    weapon: c.weapon,
    role: c.role,
    specialMechanic: c.specialMechanic,
    imageUrl: customImageUrl,
  };
}

export function resolveSlotToCharacterId(
  slotText: string,
  characters: Character[]
): string | null {
  const cleaned = slotText.trim();
  if (!cleaned) return null;

  const parts = cleaned.split('/').map((p) => p.trim());

  for (const part of parts) {
    const baseName = part
      .replace(/\(\d+\)/g, '')
      .replace(/-\s*(cryo|electro|pyro|geo|dendro|hydro|anemo)/gi, '')
      .trim()
      .toLowerCase();

    const exact = characters.find((c) => c.name.toLowerCase() === baseName);
    if (exact) return exact.id;

    if (baseName.includes('travel')) {
      const trav = characters.find((c) =>
        c.name.toLowerCase().includes('travel')
      );
      if (trav) return trav.id;
    }

    const partial = characters.find(
      (c) =>
        c.name.toLowerCase().includes(baseName) ||
        baseName.includes(c.name.toLowerCase())
    );
    if (partial) return partial.id;
  }

  return null;
}

export function parsePresetsFromRows(
  rows: string[][],
  characters: Character[]
): RegionalPreset[] {
  if (!rows || rows.length < 2) return [];

  const presets: RegionalPreset[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const region = (row[0] ?? '').trim();
    const teamName = (row[1] ?? '').trim();
    if (!region && !teamName) continue;

    const mainDps = (row[2] ?? '').trim();
    const subDps = (row[3] ?? '').trim();
    const utility = (row[4] ?? '').trim();
    const healer = (row[5] ?? '').trim();

    presets.push({
      id: slugifyName(`${region}-${teamName}-${i}`),
      region: region || 'Custom',
      teamName: teamName || `${region} Party`,
      slots: { mainDps, subDps, utility, healer },
      resolvedCharacterIds: [
        resolveSlotToCharacterId(mainDps, characters),
        resolveSlotToCharacterId(subDps, characters),
        resolveSlotToCharacterId(utility, characters),
        resolveSlotToCharacterId(healer, characters),
      ],
    });
  }

  return presets;
}

export function reResolvePresets(
  presets: RegionalPreset[],
  characters: Character[]
): RegionalPreset[] {
  return presets.map((preset) => ({
    ...preset,
    resolvedCharacterIds: [
      resolveSlotToCharacterId(preset.slots.mainDps, characters),
      resolveSlotToCharacterId(preset.slots.subDps, characters),
      resolveSlotToCharacterId(preset.slots.utility, characters),
      resolveSlotToCharacterId(preset.slots.healer, characters),
    ],
  }));
}

export interface SheetsSyncResult {
  characters: Character[];
  presets: RegionalPreset[];
  syncedAt: string;
}

export interface SheetsMutationResult extends SheetsSyncResult {
  mode: 'added' | 'updated' | 'deleted';
  rowNumber?: number;
}

interface AppsScriptRawResponse {
  ok: boolean;
  error?: string;
  sheetTitle?: string;
  characters?: string[][];
  presets?: string[][];
  syncedAt?: string;
  mode?: 'added' | 'updated' | 'deleted';
  rowNumber?: number;
}

export function validateAppsScriptUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  if (!url) {
    throw new Error('Please paste your Google Apps Script Web App URL.');
  }
  if (!/^https:\/\/script\.google\.com\/macros\//i.test(url)) {
    throw new Error(
      'That does not look like a Google Apps Script Web App URL. It should start with https://script.google.com/macros/s/… and end with /exec.'
    );
  }
  if (url.includes('/edit') || url.includes('/projects/')) {
    throw new Error(
      'That is the Apps Script editor link. Click Deploy → New deployment → Web app and copy the Web app URL ending in /exec.'
    );
  }
  return url;
}

async function callAppsScript(
  rawUrl: string,
  payload: Record<string, unknown>
): Promise<AppsScriptRawResponse> {
  const url = validateAppsScriptUrl(rawUrl);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      // text/plain avoids a CORS preflight OPTIONS request, which Google Apps Script Web Apps do not serve
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Could not reach your Apps Script Web App. Check the URL and verify your deployment has "Who has access: Anyone".'
    );
  }

  const text = await response.text();
  if (
    text.trim().toLowerCase().startsWith('<!doctype html') ||
    text.includes('accounts.google.com')
  ) {
    throw new Error(
      'Google returned a sign-in page instead of JSON. In Apps Script, click Deploy → Manage deployments and set "Who has access" to "Anyone" (Execute as: "Me").'
    );
  }

  let data: AppsScriptRawResponse;
  try {
    data = JSON.parse(text) as AppsScriptRawResponse;
  } catch {
    throw new Error(
      `Unexpected response from Apps Script (HTTP ${response.status}). Make sure you deployed the Genshin Guru bridge script as a Web App.`
    );
  }

  if (!data.ok) {
    throw new Error(
      data.error || `Apps Script returned an error (HTTP ${response.status}).`
    );
  }

  return data;
}

export async function fetchRosterFromAppsScript(
  appsScriptUrl: string,
  secret = ''
): Promise<SheetsSyncResult> {
  const data = await callAppsScript(appsScriptUrl, {
    action: 'read',
    secret: secret.trim(),
  });

  const charRows = data.characters ?? [];
  const presetRows = data.presets ?? [];
  const characters = parseCharactersFromRows(charRows);

  if (characters.length === 0) {
    throw new Error(
      'Connected to your Apps Script bridge, but found no characters in the "All Characters" tab.'
    );
  }

  const presets = parsePresetsFromRows(presetRows, characters);
  return {
    characters,
    presets,
    syncedAt: data.syncedAt || new Date().toISOString(),
  };
}

export async function upsertCharacterInSheet(
  appsScriptUrl: string,
  secret: string,
  input: CharacterInput,
  originalName?: string
): Promise<SheetsMutationResult> {
  const data = await callAppsScript(appsScriptUrl, {
    action: 'upsertCharacter',
    secret: secret.trim(),
    originalName: (originalName ?? '').trim(),
    character: {
      name: input.name.trim(),
      level: input.level,
      element: input.element,
      isHealer: input.isHealer,
      constellationsRaw: input.constellationsRaw.trim(),
      rarity: input.rarity,
      weapon: input.weapon,
      role: input.role.trim() || 'Support',
      specialMechanic: input.specialMechanic.trim() || 'Standard',
      imageUrl: (input.imageUrl ?? '').trim(),
    },
  });

  const characters = parseCharactersFromRows(data.characters ?? []);
  const presets = parsePresetsFromRows(data.presets ?? [], characters);
  return {
    characters,
    presets,
    syncedAt: data.syncedAt || new Date().toISOString(),
    mode: data.mode ?? (originalName ? 'updated' : 'added'),
    rowNumber: data.rowNumber,
  };
}

export async function deleteCharacterInSheet(
  appsScriptUrl: string,
  secret: string,
  characterName: string
): Promise<SheetsMutationResult> {
  const data = await callAppsScript(appsScriptUrl, {
    action: 'deleteCharacter',
    secret: secret.trim(),
    name: characterName.trim(),
  });

  const characters = parseCharactersFromRows(data.characters ?? []);
  const presets = parsePresetsFromRows(data.presets ?? [], characters);
  return {
    characters,
    presets,
    syncedAt: data.syncedAt || new Date().toISOString(),
    mode: 'deleted',
    rowNumber: data.rowNumber,
  };
}

async function fetchGvizCsvTab(
  spreadsheetId: string,
  sheetName: string
): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&t=${Date.now()}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  if (
    text.trim().toLowerCase().startsWith('<!doctype html') ||
    text.includes('accounts.google.com')
  ) {
    throw new Error('SHEET_PRIVATE');
  }
  return parseDelimitedText(text);
}

export async function fetchRosterFromSheets(
  spreadsheetId: string,
  apiKey?: string,
  appsScriptUrl?: string,
  appsScriptSecret?: string
): Promise<SheetsSyncResult> {
  const cleanAppsScriptUrl = (appsScriptUrl ?? '').trim();

  // Path 0: Two-way Google Apps Script Web App bridge (works even with a private sheet!)
  if (cleanAppsScriptUrl) {
    return fetchRosterFromAppsScript(cleanAppsScriptUrl, appsScriptSecret ?? '');
  }

  const cleanId = spreadsheetId.trim();
  const cleanKey = (apiKey ?? '').trim();

  if (!cleanId) {
    throw new Error('Please provide a Google Spreadsheet ID or Apps Script Web App URL.');
  }

  // Path 1: Google Sheets API v4 when an API key is configured
  if (cleanKey) {
    const ranges = ['All Characters!A1:J200', 'Party by Region!A1:F100'];
    const params = new URLSearchParams();
    for (const r of ranges) {
      params.append('ranges', r);
    }
    params.set('key', cleanKey);

    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values:batchGet?${params.toString()}`;

    const response = await fetch(url);
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson?.error?.message) {
          detail = errJson.error.message;
        }
      } catch {
        // ignore json parse error
      }
      throw new Error(
        `Google Sheets API error (${detail}). Make sure your Sheet is link-viewable ("Anyone with the link can view") and your API key has Google Sheets API enabled.`
      );
    }

    const data = await response.json();
    const valueRanges: Array<{ values?: string[][] }> = data.valueRanges ?? [];
    const charRows = valueRanges[0]?.values ?? [];
    const presetRows = valueRanges[1]?.values ?? [];

    const characters = parseCharactersFromRows(charRows);
    if (characters.length === 0) {
      throw new Error(
        'Connected to the sheet, but found no characters in the "All Characters" tab.'
      );
    }

    const presets = parsePresetsFromRows(presetRows, characters);
    return {
      characters,
      presets,
      syncedAt: new Date().toISOString(),
    };
  }

  // Path 2: Zero-key public GViz CSV fetch (works immediately when sheet is link-viewable)
  try {
    const charRows = await fetchGvizCsvTab(cleanId, 'All Characters');
    const characters = parseCharactersFromRows(charRows);
    if (characters.length === 0) {
      throw new Error('SHEET_PRIVATE');
    }

    let presets: RegionalPreset[] = [];
    try {
      const presetRows = await fetchGvizCsvTab(cleanId, 'Party by Region');
      presets = parsePresetsFromRows(presetRows, characters);
    } catch {
      // Optional tab
    }

    return {
      characters,
      presets,
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'SHEET_PRIVATE') {
      throw new Error(
        'Your Google Sheet is currently private. Connect the Apps Script Web App bridge above for private read/write sync, set Share → "Anyone with the link can view", or paste rows below.'
      );
    }
    throw new Error(
      'Could not reach your Google Sheet directly (it may be private). Connect the Apps Script Web App bridge above, set sharing to "Anyone with the link can view", or paste rows below.'
    );
  }
}
