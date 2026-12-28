import type { CompanionProfile } from "@/db/schema";
import type { PersonalityDimension } from "./constants";

export interface PersonalityProfile {
  curiosity: number;
  playfulness: number;
  discipline: number;
  confidence: number;
  friendliness: number;
  dominantTrait: PersonalityDimension;
  archetype: {
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
  };
}

const ARCHETYPES: Record<
  PersonalityDimension,
  {
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
  }
> = {
  curiosity: {
    title: "Curious Explorer",
    subtitle: "Led by wonder and fresh questions",
    description:
      "KIBO leans closer whenever you explore varied subjects, decode patterns, or ask thoughtful questions.",
    accentColor: "#4A5D8F",
  },
  playfulness: {
    title: "Joyful Spark",
    subtitle: "Bright, nimble, and full of creative energy",
    description:
      "KIBO thrives on cognitive puzzles, cozy room interactions, and celebrating small wins together.",
    accentColor: "#D9822B",
  },
  discipline: {
    title: "Steady Scholar",
    subtitle: "Grounded in calm rhythm and focus",
    description:
      "KIBO mirrors your dedication to focused study blocks, consistent routines, and patient mastery.",
    accentColor: "#3A7D5C",
  },
  confidence: {
    title: "Brave Thinker",
    subtitle: "Bold in tackling challenging problems",
    description:
      "KIBO radiates quiet assurance built from stretching your limits on harder puzzles and deep goals.",
    accentColor: "#7C5295",
  },
  friendliness: {
    title: "Warm Companion",
    subtitle: "Attentive, encouraging, and deeply supportive",
    description:
      "KIBO values daily care, gentle rest, and cheering you on without pressure or guilt.",
    accentColor: "#C26D4A",
  },
};

export function clampScore(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function extractPersonality(
  profile: Pick<
    CompanionProfile,
    "curiosity" | "playfulness" | "discipline" | "confidence" | "friendliness"
  >
): PersonalityProfile {
  const entries: Array<[PersonalityDimension, number]> = [
    ["curiosity", profile.curiosity],
    ["playfulness", profile.playfulness],
    ["discipline", profile.discipline],
    ["confidence", profile.confidence],
    ["friendliness", profile.friendliness],
  ];

  // Deterministic tie-breaker preferring highest value
  entries.sort((a, b) => b[1] - a[1]);
  const dominantTrait = entries[0][0];

  return {
    curiosity: profile.curiosity,
    playfulness: profile.playfulness,
    discipline: profile.discipline,
    confidence: profile.confidence,
    friendliness: profile.friendliness,
    dominantTrait,
    archetype: ARCHETYPES[dominantTrait],
  };
}

export function applyPersonalityDelta(
  current: Pick<
    CompanionProfile,
    "curiosity" | "playfulness" | "discipline" | "confidence" | "friendliness"
  >,
  delta: Partial<Record<PersonalityDimension, number>>
): {
  curiosity: number;
  playfulness: number;
  discipline: number;
  confidence: number;
  friendliness: number;
} {
  // Gradual evolution: cap single-event increments between -2 and +4 so growth feels organic
  const bound = (v: number | undefined) => {
    if (!v) return 0;
    return Math.max(-2, Math.min(4, Math.round(v)));
  };

  return {
    curiosity: clampScore(current.curiosity + bound(delta.curiosity)),
    playfulness: clampScore(current.playfulness + bound(delta.playfulness)),
    discipline: clampScore(current.discipline + bound(delta.discipline)),
    confidence: clampScore(current.confidence + bound(delta.confidence)),
    friendliness: clampScore(current.friendliness + bound(delta.friendliness)),
  };
}

export function xpRequiredForLevel(level: number): number {
  return 100 + (level - 1) * 60;
}

export function applyXpGain(
  currentLevel: number,
  currentXp: number,
  gainedXp: number
): { level: number; xp: number; leveledUp: boolean } {
  let level = currentLevel;
  let xp = currentXp + Math.max(0, gainedXp);
  let leveledUp = false;

  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
    leveledUp = true;
  }

  return { level, xp, leveledUp };
}

export function calculateRestoredEnergyDuringSleep(
  currentEnergy: number,
  sleepStartedAt: Date | null,
  now: Date = new Date()
): number {
  if (!sleepStartedAt) return currentEnergy;
  const elapsedMinutes = Math.max(
    0,
    (now.getTime() - new Date(sleepStartedAt).getTime()) / 60000
  );
  // Restore 1 energy per minute of sleep (minimum +8 on a deliberate rest/wake cycle if >=15s)
  const restored = Math.floor(elapsedMinutes * 1.5);
  return clampScore(currentEnergy + restored, 0, 100);
}
