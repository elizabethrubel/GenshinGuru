export type StygianDifficulty =
  | 'hard-or-below'
  | 'menacing-fearless'
  | 'dire';

export interface StygianBattlefieldSpec {
  slot: 1 | 2 | 3;
  encounterId: string;
  enhancedTitle: string;
  advantages: string[];
  disadvantages?: string[];
  stygianMechanic: string;
}

export interface StygianCycleDefinition {
  id: string;
  version: string;
  name: string;
  location: string;
  startIso: string;
  endIso: string;
  outbreakEndIso: string;
  battlefields: [
    StygianBattlefieldSpec,
    StygianBattlefieldSpec,
    StygianBattlefieldSpec,
  ];
}

export const CURRENT_STYGIAN_CYCLE: StygianCycleDefinition = {
  id: 'stygian-7-2',
  version: '7.2',
  name: 'Battle Amid the Great Waves',
  location: 'Ley Line Disturbance · Sal Terrae, Liyue',
  startIso: '2026-11-11T10:00:00Z',
  endIso: '2026-12-15T03:59:00Z',
  outbreakEndIso: '2026-11-21T03:59:00Z',
  battlefields: [
    {
      slot: 1,
      encounterId: 'wavebinder',
      enhancedTitle: 'Wavebinder: Stormfang',
      advantages: ['Stellar Glimmer', 'Electro'],
      stygianMechanic:
        'Drinks from his flask to stack Courage and enter high-RES Valiant Zrrztks. Keep Radiance: Stellar Glimmer active and hit with Electro / Stellar-Conduct to drain Courage and trigger massive shield-break backlash DMG.',
    },
    {
      slot: 2,
      encounterId: 'emperor-of-fire-and-iron',
      enhancedTitle: 'Emperor of Fire and Iron: Ordained Conquest',
      advantages: ['Hydro'],
      disadvantages: ['Pyro'],
      stygianMechanic:
        'Twin molten Pyro horns grant extreme All-RES and summon Sternshield Crabs on Fearless/Dire. Extinguish the crabs and horns with Hydro reactions so the crabs crash into the boss for huge horn DMG.',
    },
    {
      slot: 3,
      encounterId: 'radiant-moongecko',
      enhancedTitle: 'Radiant Moongecko: Entangled Fangs',
      advantages: ['Geo', 'Healer'],
      stygianMechanic:
        'Applies Radiant Cocoon (reduced DMG/healing + boss Geo RES) until a character is healed to full HP, and spawns a multi-layered Geo Moonstone Anchor that must be shattered with Geo/Claymore to interrupt its AoE nuke.',
    },
  ],
};

export const STYGIAN_DIFFICULTY_META: Record<
  StygianDifficulty,
  {
    label: string;
    shortLabel: string;
    strictNoOverlap: boolean;
    exaltedBoonActive: boolean;
    timeLimit: string;
    ruleSummary: string;
  }
> = {
  'hard-or-below': {
    label: 'Normal – Hard (D1–D3)',
    shortLabel: 'Normal–Hard',
    strictNoOverlap: false,
    exaltedBoonActive: true,
    timeLimit: '10 min / boss',
    ruleSummary:
      'Characters can be reused across all 3 battlefields · Exalted Ones receive +20% HP, ATK & DEF · Co-Op matchmaking enabled.',
  },
  'menacing-fearless': {
    label: 'Menacing – Fearless (D4–D5)',
    shortLabel: 'Menacing–Fearless',
    strictNoOverlap: true,
    exaltedBoonActive: true,
    timeLimit: '120s / boss',
    ruleSummary:
      'Strict 3-team lockout (12 unique characters — no reuse) · Exalted Ones receive +20% HP, ATK & DEF Eminent Boon.',
  },
  dire: {
    label: 'Dire (D6)',
    shortLabel: 'Dire',
    strictNoOverlap: true,
    exaltedBoonActive: false,
    timeLimit: '120s / boss',
    ruleSummary:
      'Strict 3-team lockout (12 unique characters — no reuse) · Exalted Ones Eminent Boon is disabled at maximum Ley Line Disturbance.',
  },
};

/**
 * Sensible default Exalted Ones drawn from top 7.2 Dire clearers that overlap with the roster.
 * Players can toggle today's exact in-game daily Exalted Ones directly in the Stygian tab.
 */
export const DEFAULT_EXALTED_CHARACTER_IDS: string[] = [
  'flins',
  'zibai',
  'lauma',
  'mitya',
  'traveller',
  'bennett',
  'fischl',
  'aino',
];

export interface StygianDayStatus {
  todayLabel: string;
  isActiveNow: boolean;
  daysRemaining: number;
  outbreakActive: boolean;
  statusLine: string;
}

export function getStygianDayStatus(
  cycle: StygianCycleDefinition,
  now: Date = new Date()
): StygianDayStatus {
  const todayLabel = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const startMs = Date.parse(cycle.startIso);
  const endMs = Date.parse(cycle.endIso);
  const outbreakEndMs = Date.parse(cycle.outbreakEndIso);
  const nowMs = now.getTime();

  const isActiveNow = nowMs >= startMs && nowMs <= endMs;
  const daysRemaining = Math.max(
    0,
    Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24))
  );
  const outbreakActive = nowMs >= startMs && nowMs <= outbreakEndMs;

  let statusLine = '';
  if (isActiveNow) {
    statusLine =
      daysRemaining <= 1
        ? 'Final day of cycle · Resets tomorrow'
        : `${daysRemaining} days left in Version ${cycle.version} cycle`;
  } else if (nowMs < startMs) {
    const daysUntil = Math.ceil((startMs - nowMs) / (1000 * 60 * 60 * 24));
    statusLine = `Opens in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`;
  } else {
    statusLine = `Version ${cycle.version} cycle ended — swap bosses below to match the latest rotation`;
  }

  return {
    todayLabel,
    isActiveNow,
    daysRemaining,
    outbreakActive,
    statusLine,
  };
}
