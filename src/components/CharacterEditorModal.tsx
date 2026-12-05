import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Character,
  CharacterInput,
  ElementType,
  WeaponType,
} from '../types/genshin';
import {
  buildCharacterFromInput,
  characterToInput,
  slugifyName,
} from '../services/sheetsApi';
import { BATTLE_READY_LEVEL } from '../engine/teamAnalyzer';
import { CharacterPortrait } from './CharacterPortrait';
import { ElementIcon } from './ElementIcon';

interface CharacterEditorModalProps {
  mode: 'add' | 'edit';
  character?: Character;
  existingCharacters: Character[];
  hasWriteBridge: boolean;
  onSave: (input: CharacterInput, originalName?: string) => Promise<void>;
  onDelete?: (character: Character) => Promise<void>;
  onOpenSettings: () => void;
  onClose: () => void;
}

const ELEMENTS: ElementType[] = [
  'Cryo',
  'Electro',
  'Pyro',
  'Geo',
  'Dendro',
  'Hydro',
  'Anemo',
];

const WEAPONS: WeaponType[] = [
  'Sword',
  'Polearm',
  'Bow',
  'Catalyst',
  'Claymore',
];

const LEVEL_PRESETS = [1, 40, 70, 80, 90];

const ROLE_PRESETS = [
  'On-Field DPS',
  'Off-Field Sub-DPS',
  'Support / Healer',
  'Off-Field Support',
  'Shielder / Support',
  'Healer',
  'On-Field Driver',
];

const MECHANIC_PRESETS = [
  { label: 'Standard', value: 'Standard' },
  { label: 'Moonsign', value: 'Moonsign (+1 Moonsign Level)' },
  {
    label: 'Lunar-Charged',
    value: 'Lunar Enabler (Lunar-Charged / Moonsign)',
  },
  { label: 'Lunar-Bloom', value: 'Lunar Enabler (Lunar-Bloom / Moonsign)' },
  {
    label: 'Lunar-Crystallize',
    value: 'Lunar Enabler (Lunar-Crystallize / Moonsign)',
  },
  { label: 'Stellar-Conduct', value: 'Stellar Glimmer (Stellar-Conduct)' },
  { label: 'Nightsoul', value: "Nightsoul's Blessing" },
  { label: 'Arkhe: Ousia', value: 'Arkhe: Ousia' },
  { label: 'Arkhe: Pneuma', value: 'Arkhe: Pneuma' },
  { label: 'Hexerei', value: 'Hexerei' },
  {
    label: 'Overloaded Specialist',
    value: 'Overloaded Specialist (Pyro/Electro Shred)',
  },
];

function createEmptyInput(): CharacterInput {
  return {
    name: '',
    level: 1,
    element: 'Pyro',
    isHealer: false,
    constellationsRaw: '',
    rarity: 5,
    weapon: 'Sword',
    role: 'On-Field DPS',
    specialMechanic: 'Standard',
    imageUrl: '',
  };
}

export function CharacterEditorModal({
  mode,
  character,
  existingCharacters,
  hasWriteBridge,
  onSave,
  onDelete,
  onOpenSettings,
  onClose,
}: CharacterEditorModalProps) {
  const initialInput = useMemo(
    () =>
      mode === 'edit' && character
        ? characterToInput(character)
        : createEmptyInput(),
    [mode, character]
  );

  const [name, setName] = useState(initialInput.name);
  const [levelStr, setLevelStr] = useState(String(initialInput.level));
  const [element, setElement] = useState<ElementType>(initialInput.element);
  const [isHealer, setIsHealer] = useState(initialInput.isHealer);
  const [constellationsRaw, setConstellationsRaw] = useState(
    initialInput.constellationsRaw
  );
  const [rarity, setRarity] = useState<4 | 5>(initialInput.rarity);
  const [weapon, setWeapon] = useState<WeaponType>(initialInput.weapon);
  const [role, setRole] = useState(initialInput.role);
  const [specialMechanic, setSpecialMechanic] = useState(
    initialInput.specialMechanic
  );
  const [imageUrl, setImageUrl] = useState(initialInput.imageUrl ?? '');
  const [showImageField, setShowImageField] = useState(
    Boolean(initialInput.imageUrl)
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = isSaving || isDeleting;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const parsedLevel = useMemo(() => {
    const num = Number.parseInt(levelStr, 10);
    if (!Number.isFinite(num)) return 1;
    return Math.min(90, Math.max(1, num));
  }, [levelStr]);

  const previewCharacter = useMemo(
    () =>
      buildCharacterFromInput({
        name: name.trim() || 'New Character',
        level: parsedLevel,
        element,
        isHealer,
        constellationsRaw,
        rarity,
        weapon,
        role,
        specialMechanic,
        imageUrl,
      }),
    [
      name,
      parsedLevel,
      element,
      isHealer,
      constellationsRaw,
      rarity,
      weapon,
      role,
      specialMechanic,
      imageUrl,
    ]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a character name.');
      return;
    }

    const nextId = slugifyName(trimmedName);
    const originalId = character ? character.id : null;
    const duplicate = existingCharacters.find(
      (c) =>
        (c.id === nextId ||
          c.name.trim().toLowerCase() === trimmedName.toLowerCase()) &&
        c.id !== originalId
    );
    if (duplicate) {
      setError(
        `"${duplicate.name}" is already in your roster. Edit their existing card instead.`
      );
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSave(
        {
          name: trimmedName,
          level: parsedLevel,
          element,
          isHealer,
          constellationsRaw: constellationsRaw.trim(),
          rarity,
          weapon,
          role: role.trim() || 'Support',
          specialMechanic: specialMechanic.trim() || 'Standard',
          imageUrl: imageUrl.trim(),
        },
        mode === 'edit' ? character?.name : undefined
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save character to your Google Sheet.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!character || !onDelete) return;
    setError(null);
    setIsDeleting(true);
    try {
      await onDelete(character);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not delete character from your Google Sheet.'
      );
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const isUnbuilt = previewCharacter.level < BATTLE_READY_LEVEL;

  return (
    <div
      className="overlay-backdrop centered"
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'add'
          ? 'Add character to roster'
          : `Edit ${character?.name ?? 'character'}`
      }
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-panel editor-modal-panel">
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className={`circle-node-ring el-${previewCharacter.element}`}>
              <CharacterPortrait character={previewCharacter} size={48} />
              <span
                className={`circle-node-lv ${isUnbuilt ? 'unbuilt' : ''}`}
              >
                {previewCharacter.level}
              </span>
            </div>
            <div>
              <h3 className="drawer-title">
                {mode === 'add'
                  ? 'Add Character to Roster'
                  : `Edit ${character?.name}`}
              </h3>
              <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                <span className={`el-text-${previewCharacter.element}`}>
                  {previewCharacter.element}
                </span>
                {' · '}
                {previewCharacter.rarity}★ {previewCharacter.weapon}
                {' · '}C{previewCharacter.constellations.length}
                {' · '}
                {isUnbuilt ? 'Unbuilt' : 'Battle-Ready'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="ghost-action"
            onClick={onClose}
            disabled={busy}
            aria-label="Close character editor"
          >
            <X size={16} />
          </button>
        </div>

        <form className="drawer-body" onSubmit={handleSubmit}>
          {/* Sync destination indicator */}
          <div
            className={`editor-sync-banner ${
              hasWriteBridge ? 'connected' : 'local'
            }`}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
              }}
            >
              {hasWriteBridge ? (
                <Cloud size={14} style={{ color: 'var(--ok)', flexShrink: 0 }} />
              ) : (
                <CloudOff
                  size={14}
                  style={{ color: 'var(--warn)', flexShrink: 0 }}
                />
              )}
              <span>
                {hasWriteBridge
                  ? 'Connected — changes write straight to your "All Characters" Google Sheet.'
                  : 'Saves locally in this browser. Connect Apps Script Sync to update your Google Sheet automatically.'}
              </span>
            </div>
            {!hasWriteBridge && (
              <button
                type="button"
                className="editor-sync-link"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                Set up Sync
              </button>
            )}
          </div>

          {/* Name & Level row */}
          <div className="editor-grid-2">
            <div className="field-group">
              <label htmlFor="char-name" className="field-label">
                Character Name
              </label>
              <input
                id="char-name"
                type="text"
                className="field-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Furina, Nahida, Traveller"
                required
                autoFocus={mode === 'add'}
                disabled={busy}
              />
            </div>

            <div className="field-group">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <label htmlFor="char-level" className="field-label">
                  Level (1–90)
                </label>
                <div className="editor-chip-row compact">
                  {LEVEL_PRESETS.map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      className={`editor-chip ${
                        parsedLevel === lv ? 'active' : ''
                      }`}
                      disabled={busy}
                      onClick={() => setLevelStr(String(lv))}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="char-level"
                type="number"
                min={1}
                max={90}
                className="field-input"
                value={levelStr}
                onChange={(e) => setLevelStr(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>

          {/* Element picker */}
          <div className="field-group">
            <span className="field-label">Element (Type)</span>
            <div className="editor-element-grid">
              {ELEMENTS.map((el) => (
                <button
                  key={el}
                  type="button"
                  className={`editor-element-btn el-${el} ${
                    element === el ? 'active' : ''
                  }`}
                  disabled={busy}
                  onClick={() => setElement(el)}
                >
                  <ElementIcon element={el} size={14} />
                  <span>{el}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Rarity, Weapon & Healer */}
          <div className="editor-grid-3">
            <div className="field-group">
              <span className="field-label">Rarity</span>
              <div className="editor-segmented">
                {([5, 4] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`editor-seg-btn ${rarity === r ? 'active' : ''}`}
                    disabled={busy}
                    onClick={() => setRarity(r)}
                  >
                    {r}★
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="char-weapon" className="field-label">
                Weapon
              </label>
              <select
                id="char-weapon"
                className="field-input"
                value={weapon}
                onChange={(e) => setWeapon(e.target.value as WeaponType)}
                disabled={busy}
              >
                {WEAPONS.map((w) => (
                  <option key={w} value={w} style={{ background: '#111826' }}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <span className="field-label">Healer</span>
              <button
                type="button"
                className={`editor-healer-toggle ${isHealer ? 'on' : ''}`}
                disabled={busy}
                onClick={() => setIsHealer((prev) => !prev)}
                aria-pressed={isHealer}
              >
                <span>{isHealer ? 'Yes' : 'No'}</span>
                <span className={`switch ${isHealer ? 'on' : ''}`} />
              </button>
            </div>
          </div>

          {/* Constellations */}
          <div className="field-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <label htmlFor="char-constellations" className="field-label">
                Constellations
              </label>
              <span className="editor-const-pill">
                C{previewCharacter.constellations.length} unlocked
              </span>
            </div>
            <input
              id="char-constellations"
              type="text"
              className="field-input"
              value={constellationsRaw}
              onChange={(e) => setConstellationsRaw(e.target.value)}
              placeholder="Comma-separated names (e.g. Gaze of the deep, Devourer of all sins)"
              disabled={busy}
            />
            <span className="field-help">
              Leave blank for C0. Separate each unlocked constellation with a
              comma to match your sheet.
            </span>
          </div>

          {/* Role */}
          <div className="field-group">
            <label htmlFor="char-role" className="field-label">
              Role
            </label>
            <input
              id="char-role"
              type="text"
              className="field-input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. On-Field DPS, Off-Field Sub-DPS, Support / Healer"
              disabled={busy}
            />
            <div className="editor-chip-row">
              {ROLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`editor-chip ${
                    role.trim().toLowerCase() === preset.toLowerCase()
                      ? 'active'
                      : ''
                  }`}
                  disabled={busy}
                  onClick={() => {
                    setRole(preset);
                    if (preset.toLowerCase().includes('healer')) {
                      setIsHealer(true);
                    }
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Special Mechanic / Archetype */}
          <div className="field-group">
            <label htmlFor="char-mechanic" className="field-label">
              Special Mechanic / Archetype
            </label>
            <input
              id="char-mechanic"
              type="text"
              className="field-input"
              value={specialMechanic}
              onChange={(e) => setSpecialMechanic(e.target.value)}
              placeholder="e.g. Standard (ATK Buffer), Moonsign (+1 Moonsign Level)"
              disabled={busy}
            />
            <div className="editor-chip-row">
              {MECHANIC_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`editor-chip ${
                    specialMechanic.trim().toLowerCase() ===
                    preset.value.toLowerCase()
                      ? 'active'
                      : ''
                  }`}
                  disabled={busy}
                  onClick={() => setSpecialMechanic(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Custom Portrait URL */}
          <div>
            {!showImageField ? (
              <button
                type="button"
                className="ghost-action"
                style={{ padding: '4px 0', fontSize: 12 }}
                onClick={() => setShowImageField(true)}
              >
                <Plus size={12} />
                Add custom portrait image URL (optional)
              </button>
            ) : (
              <div className="field-group">
                <label htmlFor="char-image" className="field-label">
                  Portrait Image URL (Optional)
                </label>
                <input
                  id="char-image"
                  type="url"
                  className="field-input"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://… (leave empty to use bundled portrait or element icon)"
                  disabled={busy}
                />
              </div>
            )}
          </div>

          {error && <div className="note-line danger">{error}</div>}

          {/* Footer actions */}
          <div className="editor-footer">
            <div>
              {mode === 'edit' && character && onDelete && (
                <>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      className="ghost-action editor-danger-btn"
                      disabled={busy}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={13} />
                      Delete
                    </button>
                  ) : (
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={busy}
                        onClick={() => void handleConfirmDelete()}
                      >
                        {isDeleting ? (
                          <>
                            <Loader2 size={13} className="spin" />
                            Deleting…
                          </>
                        ) : (
                          'Confirm Delete'
                        )}
                      </button>
                      <button
                        type="button"
                        className="ghost-action"
                        disabled={busy}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Keep
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ghost-action"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                id="btn-save-character"
                type="submit"
                className="btn-primary"
                disabled={busy}
              >
                {isSaving ? (
                  <>
                    <Loader2 size={13} className="spin" />
                    {hasWriteBridge ? 'Saving to Sheet…' : 'Saving…'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={13} />
                    {mode === 'add'
                      ? hasWriteBridge
                        ? 'Add to Google Sheet'
                        : 'Add Character'
                      : hasWriteBridge
                        ? 'Save to Google Sheet'
                        : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
