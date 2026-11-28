import { useMemo } from 'react';
import { ArrowUpRight, Search, Swords } from 'lucide-react';
import { ENCOUNTERS } from '../data/encounters';
import type {
  BossFamily,
  Character,
  EncounterDefinition,
  TeamRecommendation,
} from '../types/genshin';
import { generateRecommendedTeams } from '../engine/teamBuilder';
import { CharacterPortrait } from './CharacterPortrait';
import { NationEmblem } from './NationEmblem';

export type BossFilterKey =
  | 'All'
  | 'Normal'
  | 'Weekly'
  | 'Stygian 7.2'
  | 'My Drops';

export type BossRegionFilter =
  | 'All'
  | 'Snezhnaya'
  | 'Nod-Krai'
  | 'Natlan'
  | 'Fontaine'
  | 'Sumeru'
  | 'Inazuma'
  | 'Liyue'
  | 'Mondstadt';

export type BossFamilyFilter = 'All' | BossFamily;

interface BossesViewProps {
  roster: Character[];
  includeUnbuilt: boolean;
  search: string;
  onChangeSearch: (q: string) => void;
  filterKey: BossFilterKey;
  onChangeFilterKey: (key: BossFilterKey) => void;
  regionFilter: BossRegionFilter;
  onChangeRegionFilter: (region: BossRegionFilter) => void;
  familyFilter: BossFamilyFilter;
  onChangeFamilyFilter: (family: BossFamilyFilter) => void;
  onOpenBossInCircle: (
    boss: EncounterDefinition,
    rec: TeamRecommendation
  ) => void;
  onInspectCharacter: (char: Character) => void;
  onSendToAbyss: (
    members: Character[],
    label: string,
    half: 1 | 2
  ) => void;
}

const BOSS_CATEGORY_TABS: Array<{ key: BossFilterKey; label: string }> = [
  { key: 'All', label: 'All Bosses' },
  { key: 'Normal', label: 'Normal Bosses' },
  { key: 'Weekly', label: 'Weekly Bosses' },
  { key: 'Stygian 7.2', label: 'Stygian 7.2' },
  { key: 'My Drops', label: 'My Roster Drops' },
];

const BOSS_REGIONS: BossRegionFilter[] = [
  'All',
  'Snezhnaya',
  'Nod-Krai',
  'Natlan',
  'Fontaine',
  'Sumeru',
  'Inazuma',
  'Liyue',
  'Mondstadt',
];

const BOSS_FAMILIES: BossFamily[] = [
  'Hypostasis',
  'Regisvine',
  'Elemental Lifeforms',
  'Automatons',
  'The Abyss',
  'Fatui',
  'Mystical Beasts',
  'Natlan Saurians',
  'Radiant Beasts',
  'Other Human Factions',
  'Trounce Domains',
];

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

export function BossesView({
  roster,
  includeUnbuilt,
  search,
  onChangeSearch,
  filterKey,
  onChangeFilterKey,
  regionFilter,
  onChangeRegionFilter,
  familyFilter,
  onChangeFamilyFilter,
  onOpenBossInCircle,
  onInspectCharacter,
  onSendToAbyss,
}: BossesViewProps) {
  const rosterNameSet = useMemo(
    () => new Set(roster.map((c) => c.name.toLowerCase())),
    [roster]
  );

  // Precompute counter teams once per roster/pool change (poolLimit=12 keeps all 63 bosses snappy)
  const counterMap = useMemo(() => {
    const map = new Map<string, TeamRecommendation | null>();
    for (const boss of ENCOUNTERS) {
      const topRec =
        generateRecommendedTeams(
          roster,
          {
            archetypeId: null,
            encounterId: boss.id,
            anchorCharacterId: null,
            includeUnbuilt,
            requireSurvivability: true,
            excludedCharacterIds: [],
          },
          1,
          12
        )[0] ?? null;
      map.set(boss.id, topRec);
    }
    return map;
  }, [roster, includeUnbuilt]);

  const categoryCounts = useMemo(() => {
    let normal = 0;
    let weekly = 0;
    let stygian = 0;
    let myDrops = 0;
    for (const boss of ENCOUNTERS) {
      if (boss.category === 'World Boss') normal++;
      if (boss.category === 'Weekly Boss') weekly++;
      if (boss.isStygian72 || boss.category === 'Stygian Onslaught') stygian++;
      if (
        boss.dropsFor?.some((d) => rosterNameSet.has(d.toLowerCase()))
      ) {
        myDrops++;
      }
    }
    return {
      All: ENCOUNTERS.length,
      Normal: normal,
      Weekly: weekly,
      'Stygian 7.2': stygian,
      'My Drops': myDrops,
    };
  }, [rosterNameSet]);

  const filteredBosses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ENCOUNTERS.filter((boss) => {
      if (filterKey === 'Normal' && boss.category !== 'World Boss') return false;
      if (filterKey === 'Weekly' && boss.category !== 'Weekly Boss') return false;
      if (
        filterKey === 'Stygian 7.2' &&
        !boss.isStygian72 &&
        boss.category !== 'Stygian Onslaught'
      ) {
        return false;
      }
      if (
        filterKey === 'My Drops' &&
        !boss.dropsFor?.some((d) => rosterNameSet.has(d.toLowerCase()))
      ) {
        return false;
      }

      if (regionFilter !== 'All' && boss.region !== regionFilter) return false;
      if (familyFilter !== 'All' && boss.bossFamily !== familyFilter) {
        return false;
      }

      if (!q) return true;
      return (
        boss.name.toLowerCase().includes(q) ||
        boss.region.toLowerCase().includes(q) ||
        boss.bossFamily.toLowerCase().includes(q) ||
        boss.category.toLowerCase().includes(q) ||
        boss.summary.toLowerCase().includes(q) ||
        boss.tacticalTip.toLowerCase().includes(q) ||
        boss.keywords.some((k) => k.includes(q)) ||
        (boss.dropsFor?.some((d) => d.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [search, filterKey, regionFilter, familyFilter, rosterNameSet]);

  const hasSubFilters =
    regionFilter !== 'All' || familyFilter !== 'All' || Boolean(search.trim());

  return (
    <div>
      <div className="list-toolbar">
        <div>
          <h2 className="editorial-title" style={{ fontSize: 25 }}>
            Enemies &amp; Boss Matchups
          </h2>
          <p className="editorial-prose" style={{ marginTop: 4 }}>
            Build counter teams for all{' '}
            <strong>{categoryCounts.Normal} Normal Bosses</strong>,{' '}
            <strong>{categoryCounts.Weekly} Weekly Trounce Bosses</strong>, and
            Stygian Onslaught encounters from your in-game Enemies list —
            computed live from your{' '}
            <strong>{includeUnbuilt ? 'Lv 1–90' : 'Lv 70+'}</strong> pool.
          </p>
        </div>

        <div className="command-search-wrap" style={{ maxWidth: 310 }}>
          <Search size={14} className="command-search-icon" />
          <input
            type="text"
            className="command-input"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search boss, type, or drop (e.g. Hypostasis, Andrius)…"
          />
        </div>
      </div>

      {/* Primary Boss Type Tabs (mirrors Adventurer Handbook -> Enemies) */}
      <div className="roster-filter-bar" style={{ paddingBottom: 10 }}>
        {BOSS_CATEGORY_TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`text-tab ${filterKey === key ? 'active' : ''}`}
            onClick={() => onChangeFilterKey(key)}
          >
            {label}{' '}
            <span style={{ opacity: 0.65, fontSize: 11.5 }}>
              ({categoryCounts[key]})
            </span>
          </button>
        ))}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            aria-label="Filter by Boss Enemy Family"
            className={`inline-select ${familyFilter !== 'All' ? 'active-filter' : ''}`}
            value={familyFilter}
            onChange={(e) =>
              onChangeFamilyFilter(e.target.value as BossFamilyFilter)
            }
          >
            <option value="All">All Enemy Types…</option>
            {BOSS_FAMILIES.map((fam) => (
              <option key={fam} value={fam}>
                {fam}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Secondary Region Jump Strip with Nation Emblems */}
      <div
        className="roster-filter-bar"
        style={{
          paddingTop: 2,
          paddingBottom: 14,
          borderBottom: '1px solid var(--hairline)',
          marginBottom: 4,
        }}
      >
        {BOSS_REGIONS.map((region) => {
          const emblemColor = REGION_ACCENT[region] ?? 'var(--text-2)';
          return (
            <button
              key={region}
              type="button"
              className={`text-tab ${regionFilter === region ? 'active' : ''}`}
              onClick={() => onChangeRegionFilter(region)}
              style={{ fontSize: 12.5 }}
            >
              {region !== 'All' && (
                <NationEmblem nation={region} size={12} color={emblemColor} />
              )}
              {region === 'All' ? 'All Regions' : region}
            </button>
          );
        })}

        {hasSubFilters && (
          <button
            type="button"
            className="ghost-action"
            style={{ marginLeft: 'auto', fontSize: 12, padding: '4px 8px' }}
            onClick={() => {
              onChangeSearch('');
              onChangeRegionFilter('All');
              onChangeFamilyFilter('All');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="region-list">
        {filteredBosses.map((boss) => {
          const topRec = counterMap.get(boss.id) ?? null;
          const accent = REGION_ACCENT[boss.region] ?? 'var(--gold)';
          const ownedDropChars = (boss.dropsFor ?? [])
            .map((name) =>
              roster.find((c) => c.name.toLowerCase() === name.toLowerCase())
            )
            .filter((c): c is Character => Boolean(c));

          const mechanicTags: string[] = [];
          if (boss.avoidElements && boss.avoidElements.length > 0) {
            mechanicTags.push(`Avoid ${boss.avoidElements.join(' / ')}`);
          }
          if (boss.requiresBow) mechanicTags.push('Bring Bow');
          if (boss.requiresShielder) mechanicTags.push('Bring Shield');
          if (boss.requiresHealer) mechanicTags.push('Bring Healer');
          if (boss.requiresClaymoreOrGeo) mechanicTags.push('Geo / Claymore');

          return (
            <div key={boss.id} className="boss-row">
              {/* Left: Boss Focal Point + Family + Mechanics + Clickable Character Drops */}
              <div className="region-focal">
                <span
                  className="region-accent-bar"
                  style={{ backgroundColor: accent, height: 52 }}
                  aria-hidden="true"
                />
                <span
                  className="nation-crest-badge"
                  style={{ color: accent }}
                  aria-hidden="true"
                >
                  <NationEmblem nation={boss.region} size={17} color={accent} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="region-focal-name">
                    <span>{boss.name}</span>
                    <span className="region-parent-tag">
                      {boss.region}
                      {' ✦ '}
                      {boss.isStygian72
                        ? 'Stygian 7.2'
                        : boss.category === 'World Boss'
                          ? `Normal · ${boss.bossFamily}`
                          : boss.category}
                    </span>
                  </div>

                  {mechanicTags.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        marginTop: 4,
                      }}
                    >
                      {mechanicTags.map((tag) => {
                        const isAvoid = tag.startsWith('Avoid');
                        return (
                          <span
                            key={tag}
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '1px 7px',
                              borderRadius: 999,
                              color: isAvoid ? 'var(--danger)' : 'var(--gold-bright)',
                              background: isAvoid
                                ? 'rgba(232, 124, 124, 0.12)'
                                : 'rgba(229, 198, 135, 0.11)',
                              border: isAvoid
                                ? '1px solid rgba(232, 124, 124, 0.28)'
                                : '1px solid rgba(229, 198, 135, 0.26)',
                            }}
                          >
                            {tag}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {ownedDropChars.length > 0 && (
                    <div className="inline-drop-links">
                      <span>Drops mats for:</span>
                      {ownedDropChars.map((char, i) => (
                        <span key={char.id}>
                          <button
                            type="button"
                            className="inline-entity-link"
                            onClick={() => onInspectCharacter(char)}
                            title={`Inspect ${char.name}'s artifacts & build`}
                          >
                            {char.name} (Lv {char.level})
                          </button>
                          {i < ownedDropChars.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="region-row-sub" style={{ marginTop: 3 }}>
                    {boss.tacticalTip}
                  </div>
                </div>
              </div>

              {/* Center: Recommended 4-Portrait Team (clickable to inspect build) */}
              {topRec ? (
                <div className="region-portraits">
                  {topRec.members.map((m, idx) => (
                    <button
                      key={`${m.id}-${idx}`}
                      type="button"
                      className="region-portrait-item clickable-portrait"
                      onClick={() => onInspectCharacter(m)}
                      title={`Inspect ${m.name}'s ideal artifacts & build`}
                    >
                      <CharacterPortrait character={m} size={48} />
                      <span className="region-portrait-name">{m.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
                  Switch top bar to Pool: Lv 1–90 to see counter
                </div>
              )}

              {/* Right: Actions */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  justifyContent: 'flex-end',
                }}
              >
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!topRec}
                  onClick={() => topRec && onOpenBossInCircle(boss, topRec)}
                >
                  Open Circle
                  <ArrowUpRight size={13} />
                </button>
                <button
                  type="button"
                  className="ghost-action"
                  disabled={!topRec}
                  onClick={() =>
                    topRec && onSendToAbyss(topRec.members, boss.name, 1)
                  }
                  title={`Queue ${boss.name} team for Spiral Abyss Half 1`}
                >
                  <Swords size={13} />1
                </button>
                <button
                  type="button"
                  className="ghost-action"
                  disabled={!topRec}
                  onClick={() =>
                    topRec && onSendToAbyss(topRec.members, boss.name, 2)
                  }
                  title={`Queue ${boss.name} team for Spiral Abyss Half 2`}
                >
                  <Swords size={13} />2
                </button>
              </div>
            </div>
          );
        })}

        {filteredBosses.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 16px',
              color: 'var(--text-3)',
            }}
          >
            No bosses match your current filters.
          </div>
        )}
      </div>
    </div>
  );
}
