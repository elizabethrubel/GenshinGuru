import { ENCOUNTERS } from '../data/encounters';
import type {
  Character,
  EncounterDefinition,
  TeamRecommendation,
} from '../types/genshin';
import { BATTLE_READY_LEVEL } from './teamAnalyzer';
import { generateRecommendedTeams } from './teamBuilder';

export interface StygianSolverOptions {
  includeUnbuilt: boolean;
  requireSurvivability: boolean;
  strictNoOverlap: boolean;
  exaltedIds: string[];
  applyExaltedBoon: boolean;
}

export interface StygianBattlefieldResult {
  slot: 1 | 2 | 3;
  encounter: EncounterDefinition;
  team: TeamRecommendation | null;
  alternatives: TeamRecommendation[];
  exaltedMembers: Character[];
  effectiveScore: number;
}

export interface StygianLevelingHint {
  character: Character;
  targetBattlefield: 1 | 2 | 3;
  bossName: string;
  reason: string;
}

export interface StygianSolution {
  battlefields: [
    StygianBattlefieldResult,
    StygianBattlefieldResult,
    StygianBattlefieldResult,
  ];
  uniqueCharacterCount: number;
  hasFullNonOverlap: boolean;
  totalScore: number;
  worthLeveling: StygianLevelingHint[];
}

function scoreTeamForStygian(
  team: TeamRecommendation,
  encounter: EncounterDefinition,
  exaltedSet: Set<string>,
  applyExaltedBoon: boolean
): number {
  let score = team.analysis.score;

  // Exalted Ones receive +20% HP, ATK & DEF on Normal through Fearless
  if (applyExaltedBoon) {
    const exaltedHits = team.members.filter((m) => exaltedSet.has(m.id)).length;
    score += exaltedHits * 4.5;
  }

  // Ensure boss-critical mechanics stay strictly respected during 3-team partitioning
  if (encounter.avoidElements?.length) {
    const badCount = team.members.filter((m) =>
      encounter.avoidElements!.includes(m.element)
    ).length;
    score -= badCount * 45;
  }
  if (encounter.requiredElements?.length) {
    const els = new Set(team.members.map((m) => m.element));
    for (const req of encounter.requiredElements) {
      if (els.has(req)) score += 10;
      else score -= 22;
    }
  }
  if (encounter.requiresHealer && !team.analysis.hasHealer) {
    score -= 28;
  }
  if (encounter.requiresClaymoreOrGeo) {
    const hasGeoOrClaymore = team.members.some(
      (m) =>
        m.weapon === 'Claymore' ||
        (m.element === 'Geo' && !encounter.avoidElements?.includes('Geo'))
    );
    if (hasGeoOrClaymore) score += 10;
    else score -= 18;
  }

  return score;
}

function hasOverlap(a: TeamRecommendation, b: TeamRecommendation): boolean {
  const idsA = new Set(a.members.map((m) => m.id));
  return b.members.some((m) => idsA.has(m.id));
}

function getStygianLevelingHints(
  roster: Character[],
  encounters: [EncounterDefinition, EncounterDefinition, EncounterDefinition]
): StygianLevelingHint[] {
  const unbuiltMap = new Map(
    roster
      .filter((c) => c.level < BATTLE_READY_LEVEL)
      .map((c) => [c.id, c])
  );
  const hints: StygianLevelingHint[] = [];
  const added = new Set<string>();

  const pushHint = (
    charId: string,
    slot: 1 | 2 | 3,
    bossName: string,
    reason: string
  ) => {
    if (added.has(charId)) return;
    const c = unbuiltMap.get(charId);
    if (!c) return;
    added.add(charId);
    hints.push({ character: c, targetBattlefield: slot, bossName, reason });
  };

  encounters.forEach((enc, idx) => {
    const slot = (idx + 1) as 1 | 2 | 3;
    if (
      enc.id === 'wavebinder' ||
      enc.requiredTags?.includes('stellar-conduct')
    ) {
      pushHint(
        'mitya',
        slot,
        enc.name,
        '5★ Stellar-Conduct Electro carry — drains Wavebinder Courage dramatically faster under Radiance: Stellar Glimmer.'
      );
      pushHint(
        'alyosha',
        slot,
        enc.name,
        `Already Lv ${unbuiltMap.get('alyosha')?.level ?? 57} — dedicated Stellar-Conduct healer & +20% Stellar-Conduct buffer, freeing Bennett for another battlefield.`
      );
    }

    if (
      enc.id === 'emperor-of-fire-and-iron' ||
      enc.requiredElements?.includes('Hydro')
    ) {
      pushHint(
        'mona',
        slot,
        enc.name,
        'Gives you a second strong Hydro breaker alongside Aino/Barbara so Hydro never gets bottlenecked across 3 locked teams.'
      );
      pushHint(
        'baizhu',
        slot,
        enc.name,
        '5★ Dendro healer & shielder who anchors Lauma Lunar-Bloom teams, freeing Barbara or Jahoda for another battlefield.'
      );
    }

    if (
      enc.id === 'radiant-moongecko' ||
      enc.requiresClaymoreOrGeo ||
      enc.requiredElements?.includes('Geo')
    ) {
      pushHint(
        'kachina',
        slot,
        enc.name,
        'Adds fast off-field Geo hits & Geo Resonance (+15% DMG) alongside Zibai to shatter Moonstone Anchors cleanly.'
      );
    }
  });

  return hints.slice(0, 3);
}

/**
 * Computes optimal 3-battlefield Stygian Onslaught recommendations from the player's live roster.
 * - Normal / Advancing / Hard: best counter team independently per battlefield (reuse allowed)
 * - Menacing / Fearless / Dire: globally optimal 3 strictly non-overlapping teams (12 unique characters)
 */
export function solveStygianLineup(
  roster: Character[],
  bossIds: [string, string, string],
  options: StygianSolverOptions
): StygianSolution {
  const fallbackEnc = ENCOUNTERS[0];
  const encounters = bossIds.map(
    (id) => ENCOUNTERS.find((e) => e.id === id) ?? fallbackEnc
  ) as [EncounterDefinition, EncounterDefinition, EncounterDefinition];

  const exaltedSet = new Set(options.exaltedIds);

  // Step 1: Generate top candidates for each of the 3 battlefields
  const candidateLists = encounters.map((enc) => {
    const raw = generateRecommendedTeams(
      roster,
      {
        archetypeId: null,
        encounterId: enc.id,
        anchorCharacterId: null,
        includeUnbuilt: options.includeUnbuilt,
        requireSurvivability: options.requireSurvivability,
        excludedCharacterIds: [],
      },
      12,
      16
    );
    return raw
      .map((team) => ({
        team,
        eff: scoreTeamForStygian(
          team,
          enc,
          exaltedSet,
          options.applyExaltedBoon
        ),
      }))
      .sort((a, b) => b.eff - a.eff);
  }) as [
    Array<{ team: TeamRecommendation; eff: number }>,
    Array<{ team: TeamRecommendation; eff: number }>,
    Array<{ team: TeamRecommendation; eff: number }>,
  ];

  let chosen: [
    TeamRecommendation | null,
    TeamRecommendation | null,
    TeamRecommendation | null,
  ] = [
    candidateLists[0][0]?.team ?? null,
    candidateLists[1][0]?.team ?? null,
    candidateLists[2][0]?.team ?? null,
  ];

  if (options.strictNoOverlap) {
    // Search all disjoint triples within top candidate pools first (<2ms)
    let bestTriple: {
      teams: [TeamRecommendation, TeamRecommendation, TeamRecommendation];
      total: number;
    } | null = null;

    for (const c0 of candidateLists[0]) {
      for (const c1 of candidateLists[1]) {
        if (hasOverlap(c0.team, c1.team)) continue;
        for (const c2 of candidateLists[2]) {
          if (hasOverlap(c0.team, c2.team) || hasOverlap(c1.team, c2.team)) {
            continue;
          }
          const total = c0.eff + c1.eff + c2.eff;
          if (!bestTriple || total > bestTriple.total) {
            bestTriple = { teams: [c0.team, c1.team, c2.team], total };
          }
        }
      }
    }

    if (bestTriple) {
      chosen = bestTriple.teams;
    } else {
      // Fallback: try all 6 sequential exclusion orders so constrained bosses get priority
      const orders: Array<[0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2]> = [
        [2, 0, 1],
        [2, 1, 0],
        [0, 2, 1],
        [0, 1, 2],
        [1, 2, 0],
        [1, 0, 2],
      ];

      let bestSeq: {
        teams: [
          TeamRecommendation | null,
          TeamRecommendation | null,
          TeamRecommendation | null,
        ];
        filled: number;
        total: number;
      } | null = null;

      for (const order of orders) {
        const picked: [
          TeamRecommendation | null,
          TeamRecommendation | null,
          TeamRecommendation | null,
        ] = [null, null, null];
        const usedIds: string[] = [];
        let filled = 0;
        let total = 0;

        for (const idx of order) {
          const enc = encounters[idx];
          const recs = generateRecommendedTeams(
            roster,
            {
              archetypeId: null,
              encounterId: enc.id,
              anchorCharacterId: null,
              includeUnbuilt: options.includeUnbuilt,
              requireSurvivability: options.requireSurvivability,
              excludedCharacterIds: usedIds,
            },
            4,
            14
          );
          const ranked = recs
            .map((team) => ({
              team,
              eff: scoreTeamForStygian(
                team,
                enc,
                exaltedSet,
                options.applyExaltedBoon
              ),
            }))
            .sort((a, b) => b.eff - a.eff);

          const best = ranked[0];
          if (best) {
            picked[idx] = best.team;
            usedIds.push(...best.team.members.map((m) => m.id));
            filled++;
            total += best.eff;
          }
        }

        if (
          !bestSeq ||
          filled > bestSeq.filled ||
          (filled === bestSeq.filled && total > bestSeq.total)
        ) {
          bestSeq = { teams: picked, filled, total };
        }
      }

      if (bestSeq) {
        chosen = bestSeq.teams;
      }
    }
  }

  // Build valid non-overlapping alternatives for each battlefield so users can shuffle cleanly
  const results = encounters.map((enc, idx) => {
    const slot = (idx + 1) as 1 | 2 | 3;
    const team = chosen[idx];
    const otherUsed = new Set<string>();
    if (options.strictNoOverlap) {
      chosen.forEach((other, j) => {
        if (j !== idx && other) {
          other.members.forEach((m) => otherUsed.add(m.id));
        }
      });
    }

    const altsRaw = options.strictNoOverlap
      ? generateRecommendedTeams(
          roster,
          {
            archetypeId: null,
            encounterId: enc.id,
            anchorCharacterId: null,
            includeUnbuilt: options.includeUnbuilt,
            requireSurvivability: options.requireSurvivability,
            excludedCharacterIds: Array.from(otherUsed),
          },
          5,
          14
        )
      : candidateLists[idx].slice(0, 5).map((c) => c.team);

    const alternatives = altsRaw.filter(
      (alt) =>
        !team ||
        alt.members
          .map((m) => m.id)
          .slice()
          .sort()
          .join('|') !==
          team.members
            .map((m) => m.id)
            .slice()
            .sort()
            .join('|')
    );

    const exaltedMembers =
      team && options.applyExaltedBoon
        ? team.members.filter((m) => exaltedSet.has(m.id))
        : [];

    const effectiveScore = team
      ? Math.round(
          Math.min(
            100,
            team.analysis.score +
              (options.applyExaltedBoon ? exaltedMembers.length * 3 : 0)
          )
        )
      : 0;

    return {
      slot,
      encounter: enc,
      team,
      alternatives,
      exaltedMembers,
      effectiveScore,
    };
  }) as [
    StygianBattlefieldResult,
    StygianBattlefieldResult,
    StygianBattlefieldResult,
  ];

  const allAssignedIds = new Set<string>();
  let totalSlotsFilled = 0;
  let totalScore = 0;
  for (const r of results) {
    if (r.team) {
      totalSlotsFilled += 4;
      totalScore += r.effectiveScore;
      r.team.members.forEach((m) => allAssignedIds.add(m.id));
    }
  }

  return {
    battlefields: results,
    uniqueCharacterCount: allAssignedIds.size,
    hasFullNonOverlap:
      totalSlotsFilled === 12 && allAssignedIds.size === 12,
    totalScore: Math.round(totalScore / 3),
    worthLeveling: getStygianLevelingHints(roster, encounters),
  };
}
