import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  SNAPSHOT_CHARACTERS,
  SNAPSHOT_PRESETS,
} from './data/rosterSnapshot';
import type {
  ActiveTab,
  AppSettings,
  BuilderFilters,
  Character,
  CharacterInput,
  ElementType,
  EncounterDefinition,
  RegionalPreset,
  SavedAbyssPair,
  SavedTeam,
  TeamRecommendation,
} from './types/genshin';
import { ARCHETYPES } from './data/archetypes';
import {
  analyzeTeam,
  BATTLE_READY_LEVEL,
  inferSlotRoles,
} from './engine/teamAnalyzer';
import {
  formatTeamAsSheetRow,
  generateRecommendedTeams,
  generateTeamsForRegion,
  type TeamRankingMode,
} from './engine/teamBuilder';
import {
  buildCharacterFromInput,
  deleteCharacterInSheet,
  fetchRosterFromSheets,
  parseCharactersFromRows,
  parseDelimitedText,
  reResolvePresets,
  upsertCharacterInSheet,
} from './services/sheetsApi';
import { askGenshinGuruGemini } from './services/geminiApi';
import {
  clearCachedPresets,
  clearCachedRoster,
  loadCachedPresets,
  loadCachedRoster,
  loadSavedAbyssPairs,
  loadSavedTeams,
  loadSettings,
  loadStygianExaltedIds,
  saveCachedPresets,
  saveCachedRoster,
  saveSavedAbyssPairs,
  saveSavedTeams,
  saveSettings,
  saveStygianExaltedIds,
} from './services/storage';
import {
  CURRENT_STYGIAN_CYCLE,
  DEFAULT_EXALTED_CHARACTER_IDS,
  type StygianDifficulty,
} from './data/stygianOnslaught';
import { Header } from './components/Header';
import { FilterPanel } from './components/FilterPanel';
import {
  TeamVisualizer,
  type OriginContext,
} from './components/TeamVisualizer';
import {
  TopTeamsView,
  type TopTeamsCategory,
} from './components/TopTeamsView';
import {
  BossesView,
  type BossFamilyFilter,
  type BossFilterKey,
  type BossRegionFilter,
} from './components/BossesView';
import { StygianOnslaughtView } from './components/StygianOnslaughtView';
import { AbyssPlanner } from './components/AbyssPlanner';
import { RegionalPresets, type NationName } from './components/RegionalPresets';
import { RosterView } from './components/RosterView';
import { SavedTeamsDrawer } from './components/SavedTeamsView';
import { SettingsModal } from './components/SettingsModal';
import { CelestialBackdrop } from './components/CelestialBackdrop';
import { CharacterBuildDrawer } from './components/CharacterBuildDrawer';
import { CharacterEditorModal } from './components/CharacterEditorModal';

const EMPTY_SLOTS: [
  Character | null,
  Character | null,
  Character | null,
  Character | null,
] = [null, null, null, null];

const VALID_TABS: ActiveTab[] = [
  'visualizer',
  'top-teams',
  'bosses',
  'stygian',
  'abyss',
  'regions',
  'roster',
];

function readTabFromHash(): ActiveTab {
  const raw = window.location.hash.replace(/^#/, '').split('?')[0].toLowerCase();
  if (raw === 'circle' || raw === 'visualizer') return 'visualizer';
  if (VALID_TABS.includes(raw as ActiveTab)) return raw as ActiveTab;
  return 'visualizer';
}

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

type CharacterEditorState =
  | { mode: 'add' }
  | { mode: 'edit'; character: Character };

export default function App() {
  const [activeTab, setActiveTabState] = useState<ActiveTab>(() =>
    readTabFromHash()
  );
  const [roster, setRoster] = useState<Character[]>(
    () => loadCachedRoster() ?? SNAPSHOT_CHARACTERS
  );
  const [presets, setPresets] = useState<RegionalPreset[]>(
    () => loadCachedPresets() ?? SNAPSHOT_PRESETS
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [editorState, setEditorState] = useState<CharacterEditorState | null>(
    null
  );

  // Shared Character Build & Artifact drawer accessible from any tab
  const [inspectedCharacter, setInspectedCharacter] =
    useState<Character | null>(null);

  // Breadcrumb origin context when jumping into Team Circle from Bosses/Regions/Roster/Top Teams
  const [originContext, setOriginContext] = useState<OriginContext | null>(null);

  // Preserved per-tab filters so switching tabs never loses your place
  const [topTeamsSearch, setTopTeamsSearch] = useState('');
  const [topTeamsCategory, setTopTeamsCategory] =
    useState<TopTeamsCategory>('All');
  const [topTeamsSortBy, setTopTeamsSortBy] =
    useState<TeamRankingMode>('ready-now');
  const [bossSearch, setBossSearch] = useState('');
  const [bossFilterKey, setBossFilterKey] = useState<BossFilterKey>('All');
  const [bossRegionFilter, setBossRegionFilter] =
    useState<BossRegionFilter>('All');
  const [bossFamilyFilter, setBossFamilyFilter] =
    useState<BossFamilyFilter>('All');
  const [stygianDifficulty, setStygianDifficulty] =
    useState<StygianDifficulty>('menacing-fearless');
  const [stygianBossIds, setStygianBossIds] = useState<
    [string, string, string]
  >([
    CURRENT_STYGIAN_CYCLE.battlefields[0].encounterId,
    CURRENT_STYGIAN_CYCLE.battlefields[1].encounterId,
    CURRENT_STYGIAN_CYCLE.battlefields[2].encounterId,
  ]);
  const [stygianExaltedIds, setStygianExaltedIds] = useState<string[]>(() =>
    loadStygianExaltedIds(DEFAULT_EXALTED_CHARACTER_IDS)
  );
  const [regionSearch, setRegionSearch] = useState('');
  const [regionNation, setRegionNation] = useState<NationName | 'All'>('All');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterElement, setRosterElement] = useState<ElementType | 'All'>('All');
  const [rosterReadiness, setRosterReadiness] = useState<
    'all' | 'ready' | 'unbuilt'
  >('all');

  // Start completely clean on landing — zero presets auto-selected!
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [filters, setFilters] = useState<BuilderFilters>({
    archetypeId: null,
    encounterId: null,
    anchorCharacterId: null,
    includeUnbuilt: false,
    requireSurvivability: true,
    excludedCharacterIds: [],
  });

  const [manualTeam, setManualTeam] = useState<TeamRecommendation | null>(null);
  const [manualSlots, setManualSlots] =
    useState<[Character | null, Character | null, Character | null, Character | null]>(
      EMPTY_SLOTS
    );
  const [selectedRecId, setSelectedRecId] = useState<string | null>(null);
  const [fatesBurstKey, setFatesBurstKey] = useState(0);

  const [isAskingGemini, setIsAskingGemini] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  // Spiral Abyss dual-team state
  const [half1Ids, setHalf1Ids] = useState<
    [string | null, string | null, string | null, string | null]
  >(['flins', 'aino', 'fischl', 'jahoda']);
  const [half2Ids, setHalf2Ids] = useState<
    [string | null, string | null, string | null, string | null]
  >(['traveller', 'xiangling', 'bennett', 'yumemizuki-mizuki']);
  const [half1Label, setHalf1Label] = useState('Lunar-Charged Ascendant');
  const [half2Label, setHalf2Label] = useState('Cryo Melt & Swirl');

  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(() =>
    loadSavedTeams()
  );
  const [savedAbyssPairs, setSavedAbyssPairs] = useState<SavedAbyssPair[]>(() =>
    loadSavedAbyssPairs()
  );

  const [toast, setToast] = useState<ToastState | null>(null);
  const notify = (
    message: string,
    action?: { label: string; onAction: () => void }
  ) =>
    setToast({
      message,
      actionLabel: action?.label,
      onAction: action?.onAction,
    });

  // Sync tab navigation with URL hash so browser Back/Forward works naturally
  const setActiveTab = (tab: ActiveTab, clearOrigin = false) => {
    setActiveTabState(tab);
    if (clearOrigin) setOriginContext(null);
    const targetHash = tab === 'visualizer' ? '#circle' : `#${tab}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(readTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(
      () => setToast(null),
      toast.actionLabel ? 4600 : 3200
    );
    return () => window.clearTimeout(t);
  }, [toast]);

  const hasWriteBridge = Boolean(settings.appsScriptUrl.trim());

  const applyRosterUpdate = (
    nextRoster: Character[],
    incomingPresets?: RegionalPreset[]
  ) => {
    setRoster(nextRoster);
    saveCachedRoster(nextRoster);

    const nextPresets =
      incomingPresets && incomingPresets.length > 0
        ? incomingPresets
        : reResolvePresets(presets, nextRoster);
    setPresets(nextPresets);
    saveCachedPresets(nextPresets);

    const byId = new Map(nextRoster.map((c) => [c.id, c]));

    // Keep open Build Drawer in sync with edits/deletes
    setInspectedCharacter((prev) => (prev ? byId.get(prev.id) ?? null : null));

    // Refresh any manual Team Circle slots/analysis referencing edited characters
    setManualSlots((prev) =>
      prev.map((slot) => (slot ? byId.get(slot.id) ?? null : null)) as [
        Character | null,
        Character | null,
        Character | null,
        Character | null,
      ]
    );
    setManualTeam((prev) => {
      if (!prev) return null;
      const refreshed = prev.members.map((m) => byId.get(m.id));
      if (refreshed.some((m) => !m)) return null;
      const tuple = refreshed as [Character, Character, Character, Character];
      const nextAnalysis = analyzeTeam(tuple);
      return {
        ...prev,
        members: tuple,
        slotLabels: inferSlotRoles(tuple),
        analysis: nextAnalysis,
      };
    });
  };

  useEffect(() => {
    if (
      settings.appsScriptUrl ||
      (settings.sheetsApiKey && settings.spreadsheetId)
    ) {
      void performLiveSync(settings, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const performLiveSync = async (
    targetSettings: AppSettings,
    silent = false
  ) => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      const result = await fetchRosterFromSheets(
        targetSettings.spreadsheetId,
        targetSettings.sheetsApiKey,
        targetSettings.appsScriptUrl,
        targetSettings.appsScriptSecret
      );
      applyRosterUpdate(result.characters, result.presets);
      const updated: AppSettings = {
        ...targetSettings,
        lastSyncedAt: result.syncedAt,
        dataSource: 'live-sheets',
      };
      setSettings(updated);
      saveSettings(updated);
      if (!silent) {
        notify(
          `Synced ${result.characters.length} characters from your Google Sheet.`
        );
        setShowSettings(false);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to refresh Google Sheet.';
      setSyncError(msg);
      if (!silent) {
        setShowSettings(true);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveCharacter = async (
    input: CharacterInput,
    originalName?: string
  ) => {
    const trimmedName = input.name.trim();

    if (settings.appsScriptUrl.trim()) {
      const result = await upsertCharacterInSheet(
        settings.appsScriptUrl,
        settings.appsScriptSecret,
        input,
        originalName
      );
      applyRosterUpdate(result.characters, result.presets);
      const updatedSettings: AppSettings = {
        ...settings,
        lastSyncedAt: result.syncedAt,
        dataSource: 'live-sheets',
      };
      setSettings(updatedSettings);
      saveSettings(updatedSettings);
      setEditorState(null);
      notify(
        result.mode === 'added'
          ? `Added ${trimmedName} (Lv ${input.level}) to your Google Sheet.`
          : `Updated ${trimmedName} (Lv ${input.level}) in your Google Sheet.`
      );
      return;
    }

    // Local fallback when Apps Script bridge is not configured yet
    const built = buildCharacterFromInput(input);
    const matchKey = (originalName ?? trimmedName).trim().toLowerCase();
    const existingIdx = roster.findIndex(
      (c) => c.name.trim().toLowerCase() === matchKey
    );
    const nextRoster =
      existingIdx !== -1
        ? roster.map((c, idx) => (idx === existingIdx ? built : c))
        : [...roster, built];

    applyRosterUpdate(nextRoster);
    const updatedSettings: AppSettings = {
      ...settings,
      dataSource: 'local-edits',
    };
    setSettings(updatedSettings);
    saveSettings(updatedSettings);
    setEditorState(null);
    notify(
      existingIdx !== -1
        ? `Updated ${built.name} locally — connect Sheet Sync to write to Google Sheets.`
        : `Added ${built.name} locally — connect Sheet Sync to write to Google Sheets.`,
      {
        label: 'Set up Sync →',
        onAction: () => {
          setToast(null);
          setShowSettings(true);
        },
      }
    );
  };

  const handleDeleteCharacter = async (character: Character) => {
    if (settings.appsScriptUrl.trim()) {
      const result = await deleteCharacterInSheet(
        settings.appsScriptUrl,
        settings.appsScriptSecret,
        character.name
      );
      applyRosterUpdate(result.characters, result.presets);
      const updatedSettings: AppSettings = {
        ...settings,
        lastSyncedAt: result.syncedAt,
        dataSource: 'live-sheets',
      };
      setSettings(updatedSettings);
      saveSettings(updatedSettings);
      setEditorState(null);
      notify(`Removed ${character.name} from your Google Sheet.`);
      return;
    }

    const nextRoster = roster.filter((c) => c.id !== character.id);
    applyRosterUpdate(nextRoster);
    const updatedSettings: AppSettings = {
      ...settings,
      dataSource: 'local-edits',
    };
    setSettings(updatedSettings);
    saveSettings(updatedSettings);
    setEditorState(null);
    notify(
      `Removed ${character.name} locally — connect Sheet Sync to update Google Sheets.`,
      {
        label: 'Set up Sync →',
        onAction: () => {
          setToast(null);
          setShowSettings(true);
        },
      }
    );
  };

  const handleImportPastedRoster = (rawText: string) => {
    const rows = parseDelimitedText(rawText);
    const parsed = parseCharactersFromRows(rows);
    if (parsed.length === 0) {
      setSyncError(
        'Could not parse any characters — include the header row (Character, Level, Type, ...).'
      );
      return;
    }
    applyRosterUpdate(parsed);
    const updated: AppSettings = {
      ...settings,
      lastSyncedAt: new Date().toISOString(),
      dataSource: 'live-sheets',
    };
    setSettings(updated);
    saveSettings(updated);
    setSyncError(null);
    setShowSettings(false);
    notify(`Updated ${parsed.length} characters from pasted spreadsheet rows.`);
  };

  const hasActiveFilterCriteria =
    Boolean(selectedRegionId) ||
    Boolean(filters.archetypeId) ||
    Boolean(filters.encounterId) ||
    Boolean(filters.anchorCharacterId) ||
    Boolean(manualTeam);

  const activeRegionPreset = useMemo(
    () => presets.find((p) => p.id === selectedRegionId) ?? null,
    [presets, selectedRegionId]
  );

  const recommendations = useMemo(() => {
    if (activeRegionPreset) {
      const charMap = new Map(roster.map((c) => [c.id, c]));
      const presetMembers = activeRegionPreset.resolvedCharacterIds
        .map((id) => (id ? charMap.get(id) ?? null : null))
        .filter((c): c is Character => Boolean(c));

      const out: TeamRecommendation[] = [];
      let excludePresetSig: string | undefined;

      if (presetMembers.length >= 4) {
        const tuple = presetMembers.slice(0, 4) as [
          Character,
          Character,
          Character,
          Character,
        ];
        excludePresetSig = tuple
          .map((m) => m.id)
          .slice()
          .sort()
          .join('|');
        const analysis = analyzeTeam(tuple);
        out.push({
          id: `preset-${activeRegionPreset.id}`,
          title: activeRegionPreset.teamName,
          subtitle: activeRegionPreset.region,
          members: tuple,
          slotLabels: inferSlotRoles(tuple),
          analysis,
          whyItWorks: `Your saved "${activeRegionPreset.region}" squad from Party by Region. Use the stronger options or Shuffle below the circle to test higher-scoring upgrades for this region.`,
          source: 'preset',
        });
      }

      const alts = generateTeamsForRegion(roster, activeRegionPreset.region, {
        includeUnbuilt: filters.includeUnbuilt,
        requireSurvivability: filters.requireSurvivability,
        excludePresetSig,
        maxResults: 7,
      });

      return [...out, ...alts];
    }

    if (
      !filters.archetypeId &&
      !filters.encounterId &&
      !filters.anchorCharacterId
    ) {
      return [];
    }
    return generateRecommendedTeams(roster, filters, 8);
  }, [activeRegionPreset, roster, filters]);

  const activeTeam: TeamRecommendation | null = useMemo(() => {
    if (manualTeam) return manualTeam;
    if (selectedRecId) {
      const found = recommendations.find((r) => r.id === selectedRecId);
      if (found) return found;
    }
    return recommendations[0] ?? null;
  }, [manualTeam, selectedRecId, recommendations]);

  const handleChangeFilters = (next: BuilderFilters) => {
    setSelectedRegionId(null);
    setFilters(next);
    setManualTeam(null);
    setManualSlots(EMPTY_SLOTS);
    setSelectedRecId(null);
    setGeminiError(null);
  };

  const loadPresetIntoCircle = (
    preset: RegionalPreset,
    _resolvedMembers?: Character[],
    initialAlt?: TeamRecommendation
  ) => {
    setSelectedRegionId(preset.id);
    setFilters((prev) => ({
      ...prev,
      archetypeId: null,
      encounterId: null,
      anchorCharacterId: null,
    }));
    setManualTeam(null);
    setManualSlots(EMPTY_SLOTS);
    setSelectedRecId(initialAlt ? initialAlt.id : `preset-${preset.id}`);
    setFatesBurstKey((k) => k + 1);
  };

  const handleSelectRegionDropdown = (presetId: string | null) => {
    if (!presetId) {
      setSelectedRegionId(null);
      setManualTeam(null);
      setManualSlots(EMPTY_SLOTS);
      setSelectedRecId(null);
      return;
    }
    const preset = presets.find((p) => p.id === presetId);
    if (preset) {
      loadPresetIntoCircle(preset);
    }
  };

  // Context-aware shuffle: cycles through strong alternatives within the current Region/Boss/Filter
  const handleShuffleTeam = () => {
    if (recommendations.length > 1) {
      const currentIdx = recommendations.findIndex(
        (r) => r.id === activeTeam?.id
      );
      const nextIdx =
        currentIdx === -1 ? 1 : (currentIdx + 1) % recommendations.length;
      const next = recommendations[nextIdx];
      setManualTeam(null);
      setManualSlots(next.members);
      setSelectedRecId(next.id);
      setFatesBurstKey((k) => k + 1);
      const label =
        next.source === 'preset'
          ? `Returned to Sheet Preset (Score ${next.analysis.score})`
          : `Shuffled to ${next.title} (Score ${next.analysis.score})`;
      notify(label);
      return;
    }
    handleFatesPick();
  };

  const handleSwapSlot = (slotIndex: number, nextChar: Character) => {
    if (activeTeam) {
      const nextMembers = [...activeTeam.members] as [
        Character,
        Character,
        Character,
        Character,
      ];
      nextMembers[slotIndex] = nextChar;
      const nextAnalysis = analyzeTeam(nextMembers);
      const nextRoles = inferSlotRoles(nextMembers);

      setManualSlots(nextMembers);
      setManualTeam({
        ...activeTeam,
        id: `custom-${nextMembers.map((m) => m.id).join('-')}`,
        members: nextMembers,
        slotLabels: nextRoles,
        analysis: nextAnalysis,
        subtitle:
          nextAnalysis.reactions
            .slice(0, 3)
            .map((r) => r.name)
            .join(' · ') || 'Custom Squad',
        source: 'custom',
      });
      return;
    }

    // Building manually on the blank landing circle
    const nextSlots = [...manualSlots] as [
      Character | null,
      Character | null,
      Character | null,
      Character | null,
    ];
    nextSlots[slotIndex] = nextChar;
    setManualSlots(nextSlots);

    if (nextSlots.every(Boolean)) {
      const tuple = nextSlots as [Character, Character, Character, Character];
      const nextAnalysis = analyzeTeam(tuple);
      setManualTeam({
        id: `custom-${tuple.map((m) => m.id).join('-')}`,
        title: nextAnalysis.reactions[0]?.name
          ? `${nextAnalysis.reactions[0].name} Custom Team`
          : 'Custom Party',
        subtitle:
          nextAnalysis.reactions
            .slice(0, 3)
            .map((r) => r.name)
            .join(' · ') || 'Custom Squad',
        members: tuple,
        slotLabels: inferSlotRoles(tuple),
        analysis: nextAnalysis,
        whyItWorks:
          'Custom party assembled directly on the Team Circle. Hover any chord to inspect how teammates react.',
        source: 'custom',
      });
    }
  };

  const handleAskGemini = async (question: string) => {
    setIsAskingGemini(true);
    setGeminiError(null);
    try {
      const rec = await askGenshinGuruGemini(
        question,
        roster,
        settings.geminiApiKey,
        filters.includeUnbuilt,
        filters.requireSurvivability
      );
      setSelectedRegionId(null);
      setManualSlots(rec.members);
      setManualTeam(rec);
      notify(`Genshin Guru assembled "${rec.title}".`);
    } catch (err) {
      setGeminiError(
        err instanceof Error ? err.message : 'Gemini request failed.'
      );
    } finally {
      setIsAskingGemini(false);
    }
  };

  const handleSaveTeam = (team: TeamRecommendation) => {
    const entry: SavedTeam = {
      id: `saved-${Date.now()}`,
      name: team.title,
      notes: team.whyItWorks,
      regionTag: activeRegionPreset?.region || team.archetypeId || 'Custom',
      memberIds: team.members.map((m) => m.id) as [
        string,
        string,
        string,
        string,
      ],
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...savedTeams];
    setSavedTeams(next);
    saveSavedTeams(next);
    notify(`Saved "${entry.name}".`);
  };

  const handleCopySheetRow = async (
    members: Character[],
    title: string,
    regionTag = 'Custom'
  ) => {
    const row = formatTeamAsSheetRow(members, title, regionTag);
    try {
      await navigator.clipboard.writeText(row);
      notify('Copied row — paste straight into Party by Region.');
    } catch {
      notify('Clipboard blocked; row logged in console.');
      console.info(row);
    }
  };

  const handleSendToAbyss = (
    members: Character[],
    label: string,
    half: 1 | 2
  ) => {
    const incomingIds = members.map((m) => m.id) as [
      string,
      string,
      string,
      string,
    ];
    const incomingSet = new Set(incomingIds);

    if (half === 1) {
      setHalf1Ids(incomingIds);
      setHalf1Label(label);
      setHalf2Ids(
        half2Ids.map((id) => (id && incomingSet.has(id) ? null : id)) as [
          string | null,
          string | null,
          string | null,
          string | null,
        ]
      );
    } else {
      setHalf2Ids(incomingIds);
      setHalf2Label(label);
      setHalf1Ids(
        half1Ids.map((id) => (id && incomingSet.has(id) ? null : id)) as [
          string | null,
          string | null,
          string | null,
          string | null,
        ]
      );
    }

    notify(`Queued "${label}" in Abyss Half ${half}`, {
      label: 'Open Abyss →',
      onAction: () => {
        setToast(null);
        setActiveTab('abyss', true);
      },
    });
  };

  const handleLoadPresetToVisualizer = (
    preset: RegionalPreset,
    members: Character[],
    initialAlt?: TeamRecommendation
  ) => {
    loadPresetIntoCircle(preset, members, initialAlt);
    setOriginContext({
      fromTab: 'regions',
      label: 'Regions',
      detail: preset.region,
    });
    setActiveTab('visualizer');
  };

  const handleBuildAroundCharacter = (char: Character) => {
    const sourceTab = activeTab;
    handleChangeFilters({
      ...filters,
      archetypeId: null,
      encounterId: null,
      anchorCharacterId: char.id,
      includeUnbuilt:
        char.level < BATTLE_READY_LEVEL ? true : filters.includeUnbuilt,
    });
    if (sourceTab !== 'visualizer') {
      setOriginContext({
        fromTab: sourceTab,
        label:
          sourceTab === 'roster'
            ? 'Roster'
            : sourceTab === 'bosses'
              ? 'Bosses'
              : sourceTab === 'regions'
                ? 'Regions'
                : 'Spiral Abyss',
        detail: char.name,
      });
    } else {
      setOriginContext(null);
    }
    setActiveTab('visualizer');
    notify(`Built Team Circle around ${char.name}.`);
  };

  const handleOpenBossCounter = (
    boss: EncounterDefinition,
    precomputedRec?: TeamRecommendation
  ) => {
    const sourceTab = activeTab;
    setSelectedRegionId(null);
    setFilters((prev) => ({
      ...prev,
      archetypeId: null,
      encounterId: boss.id,
      anchorCharacterId: null,
    }));
    if (precomputedRec) {
      setManualSlots(precomputedRec.members);
      setSelectedRecId(precomputedRec.id);
    } else {
      setManualSlots(EMPTY_SLOTS);
      setSelectedRecId(null);
    }
    setManualTeam(null);
    if (sourceTab !== 'visualizer') {
      setOriginContext({
        fromTab: sourceTab,
        label:
          sourceTab === 'bosses'
            ? 'Bosses'
            : sourceTab === 'roster'
              ? 'Roster'
              : sourceTab === 'regions'
                ? 'Regions'
                : 'Spiral Abyss',
        detail: boss.name,
      });
    } else {
      setOriginContext(null);
    }
    setActiveTab('visualizer');
  };

  // Playful Wish-inspired "Fate's Pick" that summons a fresh, strong, distinct constellation
  const handleFatesPick = () => {
    const baseFilters: BuilderFilters = {
      archetypeId: null,
      encounterId: null,
      anchorCharacterId: null,
      includeUnbuilt: filters.includeUnbuilt,
      requireSurvivability: filters.requireSurvivability,
      excludedCharacterIds: filters.excludedCharacterIds,
    };

    const poolMap = new Map<string, TeamRecommendation>();
    // General top picks + 1 top pick from each major archetype for rich variety
    const general = generateRecommendedTeams(roster, baseFilters, 4);
    for (const rec of general) {
      const sig = rec.members
        .map((m) => m.id)
        .slice()
        .sort()
        .join('|');
      if (!poolMap.has(sig)) poolMap.set(sig, rec);
    }

    for (const arch of ARCHETYPES) {
      const top = generateRecommendedTeams(
        roster,
        { ...baseFilters, archetypeId: arch.id },
        1
      )[0];
      if (top) {
        const sig = top.members
          .map((m) => m.id)
          .slice()
          .sort()
          .join('|');
        if (!poolMap.has(sig)) poolMap.set(sig, top);
      }
    }

    const candidates = Array.from(poolMap.values());
    if (candidates.length === 0) {
      notify('Enable Lv 1–90 in the rules menu to widen Fate’s Pick.');
      return;
    }

    const currentSig = activeTeam
      ? activeTeam.members
          .map((m) => m.id)
          .slice()
          .sort()
          .join('|')
      : '';
    const freshPool =
      candidates.length > 1
        ? candidates.filter(
            (c) =>
              c.members
                .map((m) => m.id)
                .slice()
                .sort()
                .join('|') !== currentSig
          )
        : candidates;

    const chosen = freshPool[Math.floor(Math.random() * freshPool.length)];
    setSelectedRegionId(null);
    setFilters(baseFilters);
    setSelectedRecId(null);
    setManualSlots(chosen.members);
    setManualTeam({
      ...chosen,
      id: `fates-${Date.now()}`,
      subtitle: `Fate's Pick · ${chosen.subtitle}`,
    });
    setFatesBurstKey((k) => k + 1);
    notify(`✦ Fate's Pick summoned ${chosen.title}`);
  };

  // Dynamic ambient elemental sky mood matching the active party's dominant Vision
  const ambientElement: ElementType | 'Default' = useMemo(() => {
    if (activeTab !== 'visualizer') return 'Default';
    const slots = activeTeam ? activeTeam.members : manualSlots;
    const present = slots.filter((c): c is Character => Boolean(c));
    if (present.length === 0) return 'Default';

    const counts = new Map<ElementType, number>();
    present.forEach((m, idx) => {
      counts.set(m.element, (counts.get(m.element) ?? 0) + (idx === 0 ? 1.2 : 1));
    });

    let best: ElementType = present[0].element;
    let max = -1;
    counts.forEach((val, el) => {
      if (val > max) {
        max = val;
        best = el;
      }
    });
    return best;
  }, [activeTab, activeTeam, manualSlots]);

  return (
    <div
      className="app-shell"
      data-ambient={ambientElement}
      data-tab={activeTab}
    >
      <CelestialBackdrop ambientElement={ambientElement} />
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab, true)}
        savedCount={savedTeams.length + savedAbyssPairs.length}
        includeUnbuilt={filters.includeUnbuilt}
        onToggleIncludeUnbuilt={() => {
          const next = !filters.includeUnbuilt;
          setFilters((prev) => ({ ...prev, includeUnbuilt: next }));
          notify(
            next
              ? 'Character pool widened to Lv 1–90 across all tabs.'
              : 'Character pool set to Battle-Ready (Lv 70+) across all tabs.'
          );
        }}
        onOpenSettings={() => setShowSettings(true)}
        onOpenSavedDrawer={() => setShowSavedDrawer(true)}
      />

      <main className="canvas">
        {activeTab === 'visualizer' && (
          <>
            <FilterPanel
              roster={roster}
              presets={presets}
              selectedRegionId={selectedRegionId}
              onSelectRegion={(presetId) => {
                setOriginContext(null);
                handleSelectRegionDropdown(presetId);
              }}
              filters={filters}
              onChangeFilters={(next) => {
                setOriginContext(null);
                handleChangeFilters(next);
              }}
              hasGeminiKey={Boolean(settings.geminiApiKey)}
              isAskingGemini={isAskingGemini}
              geminiError={geminiError}
              onAskGemini={(q) => void handleAskGemini(q)}
              onOpenSettings={() => setShowSettings(true)}
            />

            <TeamVisualizer
              recommendations={recommendations}
              activeTeam={activeTeam}
              manualSlots={manualSlots}
              hasActiveSelection={hasActiveFilterCriteria}
              activeRegionName={activeRegionPreset?.region ?? null}
              originContext={originContext}
              onReturnToOrigin={() => {
                if (originContext) {
                  const dest = originContext.fromTab;
                  setOriginContext(null);
                  setActiveTab(dest);
                }
              }}
              burstSignal={fatesBurstKey}
              onSelectRecommendation={(rec) => {
                setManualTeam(null);
                setManualSlots(rec.members);
                setSelectedRecId(rec.id);
              }}
              onShuffleTeam={handleShuffleTeam}
              onSwapSlot={handleSwapSlot}
              onInspectCharacter={(char) => setInspectedCharacter(char)}
              onFatesPick={() => {
                setOriginContext(null);
                handleFatesPick();
              }}
              roster={roster}
              includeUnbuilt={filters.includeUnbuilt}
              onSaveTeam={handleSaveTeam}
              onCopySheetRow={(t) =>
                void handleCopySheetRow(
                  t.members,
                  t.title,
                  activeRegionPreset?.region || t.archetypeId || 'Custom'
                )
              }
              onSendToAbyss={(t, half) =>
                handleSendToAbyss(t.members, t.title, half)
              }
              onNavigateTab={(tab) => setActiveTab(tab, true)}
            />
          </>
        )}

        {activeTab === 'top-teams' && (
          <TopTeamsView
            roster={roster}
            includeUnbuilt={filters.includeUnbuilt}
            requireSurvivability={filters.requireSurvivability}
            sortBy={topTeamsSortBy}
            onChangeSortBy={setTopTeamsSortBy}
            search={topTeamsSearch}
            onChangeSearch={setTopTeamsSearch}
            category={topTeamsCategory}
            onChangeCategory={setTopTeamsCategory}
            onOpenTeamInCircle={(team, rank) => {
              setSelectedRegionId(null);
              setFilters((prev) => ({
                ...prev,
                archetypeId: null,
                encounterId: null,
                anchorCharacterId: null,
              }));
              setSelectedRecId(null);
              setManualSlots(team.members);
              setManualTeam(team);
              setOriginContext({
                fromTab: 'top-teams',
                label: 'Top Teams',
                detail: `#${rank} · Score ${team.analysis.score}`,
              });
              setFatesBurstKey((k) => k + 1);
              setActiveTab('visualizer');
            }}
            onInspectCharacter={(char) => setInspectedCharacter(char)}
            onSendToAbyss={handleSendToAbyss}
          />
        )}

        {activeTab === 'bosses' && (
          <BossesView
            roster={roster}
            includeUnbuilt={filters.includeUnbuilt}
            search={bossSearch}
            onChangeSearch={setBossSearch}
            filterKey={bossFilterKey}
            onChangeFilterKey={setBossFilterKey}
            regionFilter={bossRegionFilter}
            onChangeRegionFilter={setBossRegionFilter}
            familyFilter={bossFamilyFilter}
            onChangeFamilyFilter={setBossFamilyFilter}
            onOpenBossInCircle={(boss, rec) =>
              handleOpenBossCounter(boss, rec)
            }
            onInspectCharacter={(char) => setInspectedCharacter(char)}
            onSendToAbyss={handleSendToAbyss}
          />
        )}

        {activeTab === 'stygian' && (
          <StygianOnslaughtView
            roster={roster}
            includeUnbuilt={filters.includeUnbuilt}
            requireSurvivability={filters.requireSurvivability}
            difficulty={stygianDifficulty}
            onChangeDifficulty={setStygianDifficulty}
            bossIds={stygianBossIds}
            onChangeBossIds={setStygianBossIds}
            exaltedIds={stygianExaltedIds}
            onChangeExaltedIds={(next) => {
              setStygianExaltedIds(next);
              saveStygianExaltedIds(next);
            }}
            onOpenTeamInCircle={(boss, team, battlefieldSlot) => {
              setSelectedRegionId(null);
              setFilters((prev) => ({
                ...prev,
                archetypeId: null,
                encounterId: boss.id,
                anchorCharacterId: null,
              }));
              setSelectedRecId(null);
              setManualSlots(team.members);
              setManualTeam(team);
              setOriginContext({
                fromTab: 'stygian',
                label: 'Stygian Onslaught',
                detail: `Battlefield ${battlefieldSlot} · ${boss.name}`,
              });
              setFatesBurstKey((k) => k + 1);
              setActiveTab('visualizer');
            }}
            onInspectCharacter={(char) => setInspectedCharacter(char)}
            onSendToAbyss={handleSendToAbyss}
          />
        )}

        {activeTab === 'abyss' && (
          <AbyssPlanner
            roster={roster}
            half1Ids={half1Ids}
            half2Ids={half2Ids}
            half1Label={half1Label}
            half2Label={half2Label}
            includeUnbuilt={filters.includeUnbuilt}
            requireSurvivability={filters.requireSurvivability}
            onChangeHalf={(half, ids, label) => {
              if (half === 1) {
                setHalf1Ids(ids);
                if (label) setHalf1Label(label);
              } else {
                setHalf2Ids(ids);
                if (label) setHalf2Label(label);
              }
            }}
            onSwapHalves={() => {
              setHalf1Ids(half2Ids);
              setHalf2Ids(half1Ids);
              setHalf1Label(half2Label);
              setHalf2Label(half1Label);
              notify('Swapped Half 1 and Half 2.');
            }}
            onSaveAbyssPair={(name) => {
              const pair: SavedAbyssPair = {
                id: `abyss-${Date.now()}`,
                name,
                half1Ids,
                half2Ids,
                half1Label,
                half2Label,
                createdAt: new Date().toISOString(),
              };
              const next = [pair, ...savedAbyssPairs];
              setSavedAbyssPairs(next);
              saveSavedAbyssPairs(next);
              notify(`Saved "${name}".`);
            }}
          />
        )}

        {activeTab === 'regions' && (
          <RegionalPresets
            presets={presets}
            roster={roster}
            includeUnbuilt={filters.includeUnbuilt}
            requireSurvivability={filters.requireSurvivability}
            search={regionSearch}
            onChangeSearch={setRegionSearch}
            selectedNation={regionNation}
            onChangeNation={setRegionNation}
            onLoadToVisualizer={handleLoadPresetToVisualizer}
            onInspectCharacter={(char) => setInspectedCharacter(char)}
            onSendToAbyss={handleSendToAbyss}
          />
        )}

        {activeTab === 'roster' && (
          <RosterView
            roster={roster}
            isSyncing={isSyncing}
            lastSyncedAt={settings.lastSyncedAt}
            hasWriteBridge={hasWriteBridge}
            search={rosterSearch}
            onChangeSearch={setRosterSearch}
            elementFilter={rosterElement}
            onChangeElementFilter={setRosterElement}
            readinessFilter={rosterReadiness}
            onChangeReadinessFilter={setRosterReadiness}
            onRefreshRoster={() => void performLiveSync(settings)}
            onOpenSettings={() => setShowSettings(true)}
            onAddCharacter={() => setEditorState({ mode: 'add' })}
            onEditCharacter={(char) =>
              setEditorState({ mode: 'edit', character: char })
            }
            onInspectCharacter={(char) => setInspectedCharacter(char)}
            onBuildAroundCharacter={handleBuildAroundCharacter}
          />
        )}
      </main>

      {inspectedCharacter && (
        <CharacterBuildDrawer
          character={inspectedCharacter}
          hasWriteBridge={hasWriteBridge}
          onClose={() => setInspectedCharacter(null)}
          onEditCharacter={(char) =>
            setEditorState({ mode: 'edit', character: char })
          }
          onBuildAroundCharacter={handleBuildAroundCharacter}
          onOpenBossCounter={(boss) => handleOpenBossCounter(boss)}
        />
      )}

      {editorState && (
        <CharacterEditorModal
          mode={editorState.mode}
          character={
            editorState.mode === 'edit' ? editorState.character : undefined
          }
          existingCharacters={roster}
          hasWriteBridge={hasWriteBridge}
          onSave={handleSaveCharacter}
          onDelete={handleDeleteCharacter}
          onOpenSettings={() => setShowSettings(true)}
          onClose={() => setEditorState(null)}
        />
      )}

      {showSavedDrawer && (
        <SavedTeamsDrawer
          roster={roster}
          savedTeams={savedTeams}
          savedAbyssPairs={savedAbyssPairs}
          onLoadTeam={(saved, members) => {
            if (members.length < 4) return;
            const tuple = members.slice(0, 4) as [
              Character,
              Character,
              Character,
              Character,
            ];
            const analysis = analyzeTeam(tuple);
            setOriginContext(null);
            setSelectedRegionId(null);
            setManualSlots(tuple);
            setManualTeam({
              id: saved.id,
              title: saved.name,
              subtitle: analysis.reactions
                .slice(0, 3)
                .map((r) => r.name)
                .join(' · '),
              members: tuple,
              slotLabels: inferSlotRoles(tuple),
              analysis,
              whyItWorks: saved.notes,
              source: 'custom',
            });
            setActiveTab('visualizer');
          }}
          onCopyTeamRow={(saved, members) =>
            void handleCopySheetRow(members, saved.name, saved.regionTag)
          }
          onDeleteTeam={(id) => {
            const next = savedTeams.filter((t) => t.id !== id);
            setSavedTeams(next);
            saveSavedTeams(next);
            notify('Removed saved team.');
          }}
          onLoadAbyssPair={(pair) => {
            setHalf1Ids(pair.half1Ids);
            setHalf2Ids(pair.half2Ids);
            setHalf1Label(pair.half1Label);
            setHalf2Label(pair.half2Label);
            setActiveTab('abyss', true);
            notify(`Loaded "${pair.name}" into Spiral Abyss.`);
          }}
          onDeleteAbyssPair={(id) => {
            const next = savedAbyssPairs.filter((p) => p.id !== id);
            setSavedAbyssPairs(next);
            saveSavedAbyssPairs(next);
            notify('Removed saved Abyss pair.');
          }}
          onClose={() => setShowSavedDrawer(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          rosterCount={roster.length}
          isSyncing={isSyncing}
          syncError={syncError}
          onSaveAndSync={(next) => performLiveSync(next)}
          onSaveOnly={(next) => {
            setSettings(next);
            saveSettings(next);
            notify('Settings saved.');
          }}
          onImportPastedRoster={handleImportPastedRoster}
          onResetSnapshot={() => {
            clearCachedRoster();
            clearCachedPresets();
            setRoster(SNAPSHOT_CHARACTERS);
            setPresets(SNAPSHOT_PRESETS);
            const reset: AppSettings = {
              ...settings,
              dataSource: 'snapshot',
              lastSyncedAt: null,
            };
            setSettings(reset);
            saveSettings(reset);
            setSyncError(null);
            notify('Restored bundled snapshot.');
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={14} color="var(--gold-bright)" />
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-action-btn"
              onClick={toast.onAction}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
