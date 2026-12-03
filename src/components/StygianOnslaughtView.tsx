import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
} from 'lucide-react';
import { ENCOUNTERS } from '../data/encounters';
import {
  CURRENT_STYGIAN_CYCLE,
  DEFAULT_EXALTED_CHARACTER_IDS,
  getStygianDayStatus,
  STYGIAN_DIFFICULTY_META,
  type StygianDifficulty,
} from '../data/stygianOnslaught';
import { solveStygianLineup } from '../engine/stygianSolver';
import { BATTLE_READY_LEVEL } from '../engine/teamAnalyzer';
import type {
  Character,
  EncounterDefinition,
  TeamRecommendation,
} from '../types/genshin';
import { CharacterPortrait } from './CharacterPortrait';
import { NationEmblem, PrimogemStar } from './NationEmblem';

interface StygianOnslaughtViewProps {
  roster: Character[];
  includeUnbuilt: boolean;
  requireSurvivability: boolean;
  difficulty: StygianDifficulty;
  onChangeDifficulty: (next: StygianDifficulty) => void;
  bossIds: [string, string, string];
  onChangeBossIds: (next: [string, string, string]) => void;
  exaltedIds: string[];
  onChangeExaltedIds: (next: string[]) => void;
  onOpenTeamInCircle: (
    boss: EncounterDefinition,
    team: TeamRecommendation,
    battlefieldSlot: 1 | 2 | 3
  ) => void;
  onInspectCharacter: (char: Character) => void;
  onSendToAbyss: (
    members: Character[],
    label: string,
    half: 1 | 2
  ) => void;
}

const REGION_ACCENT: Record<string, string> = {
  Snezhnaya: 'var(--el-cryo)',
  'Nod-Krai': 'var(--lunar)',
  Fontaine: 'var(--el-hydro)',
  Natlan: 'var(--el-pyro)',
  Sumeru: 'var(--el-dendro)',
  Inazuma: 'var(--el-electro)',
  Liyue: 'var(--el-geo)',
  Mondstadt: 'var(--el-anemo)',
};

const ROMAN = ['I', 'II', 'III'] as const;

export function StygianOnslaughtView({
  roster,
  includeUnbuilt,
  requireSurvivability,
  difficulty,
  onChangeDifficulty,
  bossIds,
  onChangeBossIds,
  exaltedIds,
  onChangeExaltedIds,
  onOpenTeamInCircle,
  onInspectCharacter,
  onSendToAbyss,
}: StygianOnslaughtViewProps) {
  const [editingExalted, setEditingExalted] = useState(false);
  const [altOffsets, setAltOffsets] = useState<[number, number, number]>([
    0, 0, 0,
  ]);

  const diffMeta = STYGIAN_DIFFICULTY_META[difficulty];
  const dayStatus = useMemo(
    () => getStygianDayStatus(CURRENT_STYGIAN_CYCLE),
    []
  );

  const defaultBossIds: [string, string, string] = [
    CURRENT_STYGIAN_CYCLE.battlefields[0].encounterId,
    CURRENT_STYGIAN_CYCLE.battlefields[1].encounterId,
    CURRENT_STYGIAN_CYCLE.battlefields[2].encounterId,
  ];

  const isCustomLineup = bossIds.some((id, i) => id !== defaultBossIds[i]);

  const solution = useMemo(
    () =>
      solveStygianLineup(roster, bossIds, {
        includeUnbuilt,
        requireSurvivability,
        strictNoOverlap: diffMeta.strictNoOverlap,
        exaltedIds,
        applyExaltedBoon: diffMeta.exaltedBoonActive,
      }),
    [
      roster,
      bossIds,
      includeUnbuilt,
      requireSurvivability,
      diffMeta.strictNoOverlap,
      diffMeta.exaltedBoonActive,
      exaltedIds,
    ]
  );

  const exaltedSet = useMemo(() => new Set(exaltedIds), [exaltedIds]);
  const ownedExalted = useMemo(
    () =>
      roster
        .filter((c) => exaltedSet.has(c.id))
        .sort((a, b) => b.level - a.level),
    [roster, exaltedSet]
  );

  const sortedRosterForPicker = useMemo(
    () => [...roster].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)),
    [roster]
  );

  const toggleExalted = (id: string) => {
    if (exaltedSet.has(id)) {
      onChangeExaltedIds(exaltedIds.filter((x) => x !== id));
    } else if (exaltedIds.length < 16) {
      onChangeExaltedIds([...exaltedIds, id]);
    }
  };

  const handleSwapBoss = (slotIdx: 0 | 1 | 2, nextId: string) => {
    const next: [string, string, string] = [...bossIds] as [
      string,
      string,
      string,
    ];
    next[slotIdx] = nextId;
    onChangeBossIds(next);
    setAltOffsets([0, 0, 0]);
  };

  const handleCycleAlt = (slotIdx: 0 | 1 | 2, totalOptions: number) => {
    if (totalOptions <= 1) return;
    setAltOffsets((prev) => {
      const next: [number, number, number] = [...prev] as [
        number,
        number,
        number,
      ];
      next[slotIdx] = (prev[slotIdx] + 1) % totalOptions;
      return next;
    });
  };

  return (
    <div className="stygian-root">
      {/* Editorial Hero Header + Live Date & Difficulty Toggle */}
      <div className="list-toolbar" style={{ alignItems: 'flex-start', gap: 20 }}>
        <div>
          <div className="stygian-date-row">
            <span className={`stygian-live-pill ${dayStatus.isActiveNow ? 'active' : ''}`}>
              <Calendar size={12} />
              <span>
                {dayStatus.isActiveNow ? 'Active Today' : 'Today'} ·{' '}
                {dayStatus.todayLabel}
              </span>
            </span>
            <span className="stygian-cycle-countdown">
              {dayStatus.statusLine}
            </span>
          </div>

          <h2 className="editorial-title" style={{ fontSize: 26, marginTop: 8 }}>
            Stygian Onslaught {CURRENT_STYGIAN_CYCLE.version} —{' '}
            {CURRENT_STYGIAN_CYCLE.name}
          </h2>
          <p className="editorial-prose" style={{ marginTop: 4 }}>
            {CURRENT_STYGIAN_CYCLE.location} ·{' '}
            <strong>{diffMeta.timeLimit}</strong> · {diffMeta.ruleSummary}
          </p>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div
            className="mode-segmented"
            role="radiogroup"
            aria-label="Stygian Onslaught difficulty tier"
          >
            {(
              [
                'hard-or-below',
                'menacing-fearless',
                'dire',
              ] as StygianDifficulty[]
            ).map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={difficulty === key}
                className={`mode-seg-btn ${difficulty === key ? 'active' : ''}`}
                onClick={() => {
                  onChangeDifficulty(key);
                  setAltOffsets([0, 0, 0]);
                }}
              >
                {STYGIAN_DIFFICULTY_META[key].shortLabel}
              </button>
            ))}
          </div>

          <div className="stygian-status-line">
            {diffMeta.strictNoOverlap ? (
              solution.hasFullNonOverlap ? (
                <span className="stygian-status-ok">
                  <CheckCircle2 size={13} />
                  12/12 unique characters · Zero overlap across 3 battlefields
                </span>
              ) : (
                <span className="stygian-status-warn">
                  Switch top bar to Pool: Lv 1–90 to fill all 12 unique slots
                </span>
              )
            ) : (
              <span className="stygian-status-ok">
                <Sparkles size={13} />
                Character reuse allowed · Top counter per battlefield
              </span>
            )}
            {isCustomLineup && (
              <button
                type="button"
                className="ghost-action"
                style={{ padding: '2px 8px', fontSize: 12 }}
                onClick={() => {
                  onChangeBossIds(defaultBossIds);
                  setAltOffsets([0, 0, 0]);
                }}
              >
                <RotateCcw size={12} />
                Reset 7.2 Lineup
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Daily Exalted Ones (+20% HP/ATK/DEF Eminent Boon) Bar */}
      <div className={`stygian-exalted-bar ${!diffMeta.exaltedBoonActive ? 'disabled' : ''}`}>
        <div className="stygian-exalted-top">
          <div className="stygian-exalted-copy">
            <span className="stygian-exalted-title">
              <PrimogemStar size={12} color="var(--gold-bright)" />
              <span>Today&apos;s Exalted Ones</span>
              <span className="stygian-boon-pill">
                {diffMeta.exaltedBoonActive
                  ? '+20% HP · ATK · DEF Active'
                  : 'Disabled on Dire'}
              </span>
            </span>
            <span className="stygian-exalted-sub">
              Exalted Ones rotate daily based on server Dire clears — toggle
              your roster below to match today&apos;s in-game list and prioritize
              boosted characters.
            </span>
          </div>

          <button
            type="button"
            className={`btn-subtle ${editingExalted ? 'active-filter' : ''}`}
            onClick={() => setEditingExalted((v) => !v)}
          >
            <SlidersHorizontal size={13} />
            <span>
              {editingExalted
                ? 'Done Editing'
                : `Edit Today's Exalted (${ownedExalted.length})`}
            </span>
          </button>
        </div>

        {!editingExalted && ownedExalted.length > 0 && (
          <div className="stygian-exalted-chips">
            {ownedExalted.map((char) => (
              <button
                key={char.id}
                type="button"
                className="stygian-exalted-chip"
                onClick={() => onInspectCharacter(char)}
                title={`${char.name} (Lv ${char.level}) — receiving +20% HP/ATK/DEF Eminent Boon`}
              >
                <CharacterPortrait character={char} size={22} />
                <span>{char.name}</span>
                <span className="stygian-chip-lv">Lv {char.level}</span>
              </button>
            ))}
          </div>
        )}

        {editingExalted && (
          <div className="stygian-exalted-picker">
            <div className="stygian-picker-toolbar">
              <span>
                Select up to 16 Exalted Ones from your roster ({exaltedIds.length}
                /16 selected)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="ghost-action"
                  style={{ fontSize: 12, padding: '3px 8px' }}
                  onClick={() =>
                    onChangeExaltedIds(DEFAULT_EXALTED_CHARACTER_IDS)
                  }
                >
                  Reset 7.2 Defaults
                </button>
                <button
                  type="button"
                  className="ghost-action"
                  style={{ fontSize: 12, padding: '3px 8px' }}
                  onClick={() => onChangeExaltedIds([])}
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="stygian-picker-grid">
              {sortedRosterForPicker.map((char) => {
                const isSelected = exaltedSet.has(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    className={`stygian-picker-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleExalted(char.id)}
                  >
                    <CharacterPortrait character={char} size={24} />
                    <span className="stygian-picker-name">{char.name}</span>
                    <span className="stygian-chip-lv">Lv {char.level}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3-Battlefield Command Grid */}
      <div className="stygian-grid">
        {solution.battlefields.map((bf, idx) => {
          const slotIdx = idx as 0 | 1 | 2;
          const cycleSpec =
            CURRENT_STYGIAN_CYCLE.battlefields[slotIdx].encounterId ===
            bf.encounter.id
              ? CURRENT_STYGIAN_CYCLE.battlefields[slotIdx]
              : null;

          const allOptions = bf.team
            ? [bf.team, ...bf.alternatives]
            : bf.alternatives;
          const activeOffset =
            allOptions.length > 0 ? altOffsets[slotIdx] % allOptions.length : 0;
          const displayedTeam = allOptions[activeOffset] ?? null;

          const accent = REGION_ACCENT[bf.encounter.region] ?? 'var(--gold)';
          const showEnhancedTitle =
            Boolean(cycleSpec) && difficulty !== 'hard-or-below';
          const displayBossName = showEnhancedTitle
            ? cycleSpec!.enhancedTitle
            : bf.encounter.name;

          const advantages =
            cycleSpec?.advantages ??
            bf.encounter.preferredElements.slice(0, 3);
          const disadvantages =
            cycleSpec?.disadvantages ?? bf.encounter.avoidElements ?? [];
          const mechanicCopy =
            cycleSpec?.stygianMechanic ?? bf.encounter.tacticalTip;

          return (
            <section key={`bf-${bf.slot}`} className="stygian-card">
              <div className="stygian-card-accent" style={{ background: accent }} />

              <div className="stygian-card-head">
                <div className="stygian-card-kicker-row">
                  <span className="stygian-bf-kicker">
                    <NationEmblem
                      nation={bf.encounter.region}
                      size={13}
                      color={accent}
                    />
                    <span>
                      Battlefield {ROMAN[slotIdx]} · {bf.encounter.region}
                    </span>
                  </span>

                  <select
                    aria-label={`Swap Battlefield ${ROMAN[slotIdx]} boss`}
                    className="stygian-boss-swap"
                    value={bf.encounter.id}
                    onChange={(e) => handleSwapBoss(slotIdx, e.target.value)}
                    title="Swap boss for future or custom Stygian rotations"
                  >
                    {ENCOUNTERS.map((enc) => (
                      <option key={enc.id} value={enc.id}>
                        {enc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <h3 className="stygian-boss-title">{displayBossName}</h3>

                <div className="stygian-trait-row">
                  {advantages.map((adv) => (
                    <span key={adv} className="stygian-trait-pill adv">
                      Advantage: {adv}
                    </span>
                  ))}
                  {disadvantages.map((dis) => (
                    <span key={dis} className="stygian-trait-pill dis">
                      Avoid: {dis}
                    </span>
                  ))}
                </div>
              </div>

              {/* Recommended 4-Character Squad */}
              {displayedTeam ? (
                <div className="stygian-squad-block">
                  <div className="stygian-squad-meta">
                    <div>
                      <div className="stygian-squad-name">
                        {displayedTeam.title}
                      </div>
                      <div className="stygian-squad-reactions">
                        {displayedTeam.subtitle}
                      </div>
                    </div>
                    <div className="stygian-score-pill">
                      <span className="stygian-score-num">
                        {activeOffset === 0
                          ? bf.effectiveScore
                          : displayedTeam.analysis.score}
                      </span>
                      <span className="stygian-score-lbl">/100</span>
                    </div>
                  </div>

                  <div className="stygian-portrait-grid">
                    {displayedTeam.members.map((member, mIdx) => {
                      const isExalted =
                        diffMeta.exaltedBoonActive && exaltedSet.has(member.id);
                      const roleLabel = displayedTeam.slotLabels[mIdx];
                      return (
                        <button
                          key={member.id}
                          type="button"
                          className={`stygian-member-tile ${isExalted ? 'exalted' : ''}`}
                          onClick={() => onInspectCharacter(member)}
                          title={`Inspect ${member.name}'s artifacts & build${
                            isExalted ? ' (Exalted One: +20% HP/ATK/DEF)' : ''
                          }`}
                        >
                          <div className="stygian-member-avatar">
                            <CharacterPortrait character={member} size={54} />
                            {isExalted && (
                              <span
                                className="stygian-exalted-badge"
                                title="Exalted One (+20% HP/ATK/DEF)"
                              >
                                ✦
                              </span>
                            )}
                          </div>
                          <span className="stygian-member-name">
                            {member.name}
                          </span>
                          <span className="stygian-member-role">
                            {roleLabel}
                          </span>
                          <span
                            className={`stygian-member-lv ${
                              member.level < BATTLE_READY_LEVEL ? 'unbuilt' : ''
                            }`}
                          >
                            Lv {member.level}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="stygian-empty-slot">
                  Not enough battle-ready characters left to fill this
                  battlefield without overlap. Toggle{' '}
                  <strong>Pool: Lv 1–90</strong> in the top bar.
                </div>
              )}

              {/* Tactical Mechanic Explanation */}
              <p className="stygian-mechanic-note">{mechanicCopy}</p>

              {/* Card Footer Actions */}
              <div className="stygian-card-footer">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!displayedTeam}
                  onClick={() =>
                    displayedTeam &&
                    onOpenTeamInCircle(bf.encounter, displayedTeam, bf.slot)
                  }
                >
                  Open Circle
                  <ArrowUpRight size={13} />
                </button>

                {allOptions.length > 1 && (
                  <button
                    type="button"
                    className="btn-subtle"
                    onClick={() => handleCycleAlt(slotIdx, allOptions.length)}
                    title="Cycle alternate non-overlapping squad for this battlefield"
                  >
                    <Shuffle size={12} />
                    <span>
                      Alt {activeOffset + 1}/{allOptions.length}
                    </span>
                  </button>
                )}

                {displayedTeam && (
                  <button
                    type="button"
                    className="ghost-action"
                    style={{ marginLeft: 'auto', padding: '5px 8px' }}
                    onClick={() =>
                      onSendToAbyss(
                        displayedTeam.members,
                        `${bf.encounter.name} (Stygian)`,
                        slotIdx === 0 ? 1 : 2
                      )
                    }
                    title="Send this squad to Spiral Abyss planner"
                  >
                    <Swords size={13} />
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Worth Leveling for Today's Stygian Onslaught */}
      {solution.worthLeveling.length > 0 && (
        <div className="stygian-leveling-section">
          <div className="section-kicker" style={{ color: 'var(--gold)' }}>
            <Sparkles size={12} style={{ marginRight: 5, verticalAlign: -1 }} />
            Worth Leveling for This Stygian Onslaught Cycle
          </div>
          <div className="stygian-leveling-grid">
            {solution.worthLeveling.map((hint) => (
              <button
                key={hint.character.id}
                type="button"
                className="stygian-leveling-card"
                onClick={() => onInspectCharacter(hint.character)}
              >
                <CharacterPortrait character={hint.character} size={44} />
                <div style={{ minWidth: 0, textAlign: 'left' }}>
                  <div className="stygian-leveling-head">
                    <strong>{hint.character.name}</strong>
                    <span className="portrait-lv-sub unbuilt">
                      Lv {hint.character.level}
                    </span>
                    <span className="stygian-bf-tag">
                      Battlefield {ROMAN[hint.targetBattlefield - 1]} ·{' '}
                      {hint.bossName}
                    </span>
                  </div>
                  <div className="stygian-leveling-reason">{hint.reason}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
