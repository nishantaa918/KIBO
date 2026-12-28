/**
 * KIBO 2.0 living-world catalogue and unlock rules.
 * Unlocks are derived from genuine achievements and level, never from
 * arbitrary timers, so the world grows with real progress.
 */

export interface LocationDef {
  id: string;
  name: string;
  description: string;
  alwaysOpen?: boolean;
  /** Unlocked when ANY of these achievement codes is held. */
  anyOfAchievements?: string[];
  /** Or when the companion reaches this level. */
  minLevel?: number;
  unlockHint: string;
  wall: string;
  floor: string;
  accent: string;
}

export interface AccessoryDef {
  id: string;
  name: string;
  description: string;
  /** Achievement code that unlocks this accessory. */
  achievementCode: string;
}

export const LOCATIONS: LocationDef[] = [
  {
    id: "sanctuary",
    name: "Cozy Sanctuary",
    description: "KIBO's home base, where every study journey begins.",
    alwaysOpen: true,
    unlockHint: "Always open",
    wall: "#F5EFE4",
    floor: "#DFCBB1",
    accent: "#3A7D5C",
  },
  {
    id: "library",
    name: "Quiet Library",
    description: "Shelves of annotated folios for focused reading.",
    anyOfAchievements: ["first_study"],
    unlockHint: "Complete your first study session",
    wall: "#E9DCC8",
    floor: "#B68F6B",
    accent: "#C26D4A",
  },
  {
    id: "garden",
    name: "Moss Garden",
    description: "A sun-dappled courtyard that grows with your streak.",
    anyOfAchievements: ["streak_3"],
    unlockHint: "Reach a 3-day study streak",
    wall: "#E4EFE2",
    floor: "#CBDCC0",
    accent: "#3A7D5C",
  },
  {
    id: "observatory",
    name: "Night Observatory",
    description: "A dome for curious minds and deep, focused sessions.",
    anyOfAchievements: ["deep_focus_25"],
    minLevel: 3,
    unlockHint: "Finish a 25-minute session or reach level 3",
    wall: "#1E2538",
    floor: "#2A3350",
    accent: "#4A5D8F",
  },
  {
    id: "study_hall",
    name: "Boss Hall",
    description: "Where KIBO's battles echo through the rafters.",
    anyOfAchievements: ["first_boss"],
    unlockHint: "Defeat your first subject boss",
    wall: "#3B2F45",
    floor: "#4A3C56",
    accent: "#7C5295",
  },
];

export const ACCESSORIES: AccessoryDef[] = [
  {
    id: "star_hat",
    name: "Starlight Hat",
    description: "A tiny pointed hat sprinkled with stars.",
    achievementCode: "game_spark",
  },
  {
    id: "scholar_scarf",
    name: "Scholar's Scarf",
    description: "A striped scarf earned in battle.",
    achievementCode: "first_boss",
  },
  {
    id: "explorer_goggles",
    name: "Explorer Goggles",
    description: "Brass goggles for discovering new places.",
    achievementCode: "world_explorer",
  },
  {
    id: "ink_quill",
    name: "Ink Quill",
    description: "A feather quill for careful revision notes.",
    achievementCode: "revision_keeper",
  },
  {
    id: "garden_crown",
    name: "Blossom Crown",
    description: "A crown of blossoms for a week-long streak.",
    achievementCode: "streak_7",
  },
];

export const SCARF_COLORS = ["#4A5D8F", "#3A7D5C", "#C26D4A", "#7C5295", "#D9822B"];

export function computeWorldUnlocks(input: {
  achievementCodes: ReadonlySet<string>;
  level: number;
}): { locations: string[]; accessories: string[] } {
  const locations = LOCATIONS.filter((loc) => {
    if (loc.alwaysOpen) return true;
    const byAchievement = (loc.anyOfAchievements ?? []).some((code) =>
      input.achievementCodes.has(code)
    );
    const byLevel = loc.minLevel !== undefined && input.level >= loc.minLevel;
    return byAchievement || byLevel;
  }).map((loc) => loc.id);

  const accessories = ACCESSORIES.filter((a) =>
    input.achievementCodes.has(a.achievementCode)
  ).map((a) => a.id);

  return { locations, accessories };
}

export function locationById(id: string): LocationDef | undefined {
  return LOCATIONS.find((l) => l.id === id);
}
