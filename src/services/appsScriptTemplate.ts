/**
 * Generates the Google Apps Script Web App bridge code that users paste into
 * Extensions -> Apps Script inside their "Genshin Roster" Google Sheet.
 *
 * Uses SpreadsheetApp.getActiveSpreadsheet() so it automatically binds to the
 * sheet without requiring extra configuration, works with private sheets, and
 * supports CORS POST requests via text/plain payloads.
 */
export function buildAppsScriptCode(secret = ''): string {
  const escapedSecret = JSON.stringify(secret.trim());

  return `/**
 * Genshin Guru — Google Sheets Two-Way Sync Bridge
 *
 * Setup (one-time, ~2 minutes):
 * 1. Open your "Genshin Roster" Google Sheet -> Extensions -> Apps Script.
 * 2. Replace everything in Code.gs with this script and click Save (Ctrl/Cmd+S).
 * 3. Click Deploy -> New deployment -> gear icon -> Web app.
 * 4. Execute as: "Me" | Who has access: "Anyone" -> click Deploy & authorize once.
 * 5. Copy the Web app URL (ends in /exec) into Genshin Guru -> Settings.
 */

const EDIT_SECRET = ${escapedSecret}; // Optional passcode; leave "" to disable
const CHARACTERS_SHEET_NAME = 'All Characters';
const PRESETS_SHEET_NAME = 'Party by Region';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'genshin-guru-bridge',
    version: 1,
    requiresSecret: Boolean(EDIT_SECRET),
  });
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (EDIT_SECRET && String(body.secret || '').trim() !== EDIT_SECRET) {
      return jsonResponse({
        ok: false,
        error: 'Invalid edit passcode. Check the Edit Passcode in Genshin Guru Settings.',
      });
    }

    const action = String(body.action || 'read');
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      const charSheet = getCharactersSheet(ss);
      const rows = readNonEmptyRows(charSheet);
      return jsonResponse({
        ok: true,
        sheetTitle: ss.getName(),
        characterCount: Math.max(0, rows.length - 1),
      });
    }

    if (action === 'read') {
      return jsonResponse(buildReadPayload(ss));
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      return jsonResponse({
        ok: false,
        error: 'Spreadsheet is busy with another update. Please try again in a moment.',
      });
    }

    try {
      if (action === 'upsertCharacter') {
        const result = upsertCharacterRow(ss, body.character || {}, body.originalName || '');
        const payload = buildReadPayload(ss);
        payload.mode = result.mode;
        payload.rowNumber = result.rowNumber;
        return jsonResponse(payload);
      }

      if (action === 'deleteCharacter') {
        const result = deleteCharacterRow(ss, body.name || '');
        const payload = buildReadPayload(ss);
        payload.mode = 'deleted';
        payload.rowNumber = result.rowNumber;
        return jsonResponse(payload);
      }

      return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function getCharactersSheet(ss) {
  const sheet = ss.getSheetByName(CHARACTERS_SHEET_NAME);
  if (!sheet) {
    throw new Error('Could not find tab "' + CHARACTERS_SHEET_NAME + '" in this spreadsheet.');
  }
  return sheet;
}

function readNonEmptyRows(sheet) {
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  if (lastRow < 1) return [];
  const values = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  return values.filter(function (row) {
    return row.some(function (cell) {
      return String(cell || '').trim() !== '';
    });
  });
}

function buildReadPayload(ss) {
  const charSheet = getCharactersSheet(ss);
  const presetSheet = ss.getSheetByName(PRESETS_SHEET_NAME);
  return {
    ok: true,
    sheetTitle: ss.getName(),
    characters: readNonEmptyRows(charSheet),
    presets: presetSheet ? readNonEmptyRows(presetSheet) : [],
    syncedAt: new Date().toISOString(),
  };
}

function resolveColumns(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 9);
  const header = sheet
    .getRange(1, 1, 1, lastCol)
    .getDisplayValues()[0]
    .map(function (h) {
      return String(h || '').trim().toLowerCase();
    });

  function col(names, fallback) {
    for (var i = 0; i < names.length; i++) {
      var idx = header.findIndex(function (h) {
        return h.indexOf(names[i]) !== -1;
      });
      if (idx !== -1) return idx;
    }
    return fallback;
  }

  var imgIdx = header.findIndex(function (h) {
    return (
      h.indexOf('image') !== -1 ||
      h.indexOf('portrait') !== -1 ||
      h.indexOf('avatar') !== -1
    );
  });

  return {
    nameIdx: col(['character', 'name'], 0),
    levelIdx: col(['level', 'lv'], 1),
    typeIdx: col(['type', 'element'], 2),
    healerIdx: col(['healer'], 3),
    constIdx: col(['constellation'], 4),
    rarityIdx: col(['rarity'], 5),
    weaponIdx: col(['weapon'], 6),
    roleIdx: col(['role'], 7),
    mechIdx: col(['special mechanic', 'archetype', 'mechanic'], 8),
    imgIdx: imgIdx,
    lastCol: lastCol,
  };
}

function findCharacterRowIndex(sheet, nameIdx, targetName) {
  const needle = String(targetName || '').trim().toLowerCase();
  if (!needle) return -1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const colValues = sheet.getRange(2, nameIdx + 1, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < colValues.length; i++) {
    if (String(colValues[i][0] || '').trim().toLowerCase() === needle) {
      return i + 2; // 1-indexed sheet row number
    }
  }
  return -1;
}

function findLastPopulatedRow(sheet, nameIdx) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return 1;
  const colValues = sheet.getRange(1, nameIdx + 1, lastRow, 1).getDisplayValues();
  for (var i = colValues.length - 1; i >= 0; i--) {
    if (String(colValues[i][0] || '').trim() !== '') {
      return i + 1;
    }
  }
  return 1;
}

function upsertCharacterRow(ss, input, originalName) {
  const sheet = getCharactersSheet(ss);
  const name = String(input.name || '').trim();
  if (!name) {
    throw new Error('Character name is required.');
  }

  const cols = resolveColumns(sheet);
  const parsedLevel = parseInt(input.level, 10);
  const level = isFinite(parsedLevel) ? Math.min(90, Math.max(1, parsedLevel)) : 1;
  const rarityStr = Number(input.rarity) === 5 ? '5★' : '4★';
  const healerStr = input.isHealer ? 'Yes' : '';

  var rowNumber = findCharacterRowIndex(sheet, cols.nameIdx, originalName || name);
  if (rowNumber === -1 && originalName && originalName.trim().toLowerCase() !== name.toLowerCase()) {
    rowNumber = findCharacterRowIndex(sheet, cols.nameIdx, name);
  }

  var mode = 'updated';
  if (rowNumber === -1) {
    rowNumber = findLastPopulatedRow(sheet, cols.nameIdx) + 1;
    mode = 'added';
  }

  // Write each mapped cell individually to preserve sheet formatting and any extra columns
  sheet.getRange(rowNumber, cols.nameIdx + 1).setValue(name);
  sheet.getRange(rowNumber, cols.levelIdx + 1).setValue(level);
  sheet.getRange(rowNumber, cols.typeIdx + 1).setValue(String(input.element || 'Anemo').trim());
  sheet.getRange(rowNumber, cols.healerIdx + 1).setValue(healerStr);
  sheet.getRange(rowNumber, cols.constIdx + 1).setValue(String(input.constellationsRaw || '').trim());
  sheet.getRange(rowNumber, cols.rarityIdx + 1).setValue(rarityStr);
  sheet.getRange(rowNumber, cols.weaponIdx + 1).setValue(String(input.weapon || 'Sword').trim());
  sheet.getRange(rowNumber, cols.roleIdx + 1).setValue(String(input.role || 'Support').trim());
  sheet.getRange(rowNumber, cols.mechIdx + 1).setValue(String(input.specialMechanic || 'Standard').trim());

  const imageUrl = String(input.imageUrl || '').trim();
  if (cols.imgIdx !== -1) {
    sheet.getRange(rowNumber, cols.imgIdx + 1).setValue(imageUrl);
  } else if (imageUrl) {
    const newCol = Math.max(sheet.getLastColumn(), cols.mechIdx + 1) + 1;
    sheet.getRange(1, newCol).setValue('Image');
    sheet.getRange(rowNumber, newCol).setValue(imageUrl);
  }

  SpreadsheetApp.flush();
  return { mode: mode, rowNumber: rowNumber };
}

function deleteCharacterRow(ss, name) {
  const sheet = getCharactersSheet(ss);
  const cols = resolveColumns(sheet);
  const rowNumber = findCharacterRowIndex(sheet, cols.nameIdx, name);
  if (rowNumber === -1) {
    throw new Error('Could not find "' + name + '" in "' + CHARACTERS_SHEET_NAME + '".');
  }
  sheet.deleteRow(rowNumber);
  SpreadsheetApp.flush();
  return { rowNumber: rowNumber };
}
`;
}
