export interface TreatItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  energyBoost: number;
  happinessBoost: number;
  personalityBoost: Partial<Record<PersonalityDimension, number>>;
  color: string;
  badge: string;
}

export interface DecorItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  slot: "floor" | "desk" | "shelf" | "ceiling" | "window";
  personalityHint: string;
}

export interface AchievementDefinition {
  code: string;
  title: string;
  description: string;
  category: "study" | "streak" | "pet" | "game" | "mission" | "world";
  rewardPoints: number;
}

export type PersonalityDimension =
  | "curiosity"
  | "playfulness"
  | "discipline"
  | "confidence"
  | "friendliness";

export const TREAT_CATALOG: TreatItem[] = [
  {
    id: "honey_biscuit",
    name: "Honey Biscuit",
    description: "Warm golden oat biscuit baked with clover honey.",
    cost: 15,
    energyBoost: 12,
    happinessBoost: 10,
    personalityBoost: { friendliness: 2 },
    color: "#D9822B",
    badge: "HB",
  },
  {
    id: "matcha_mochi",
    name: "Matcha Mochi",
    description: "Calm green-tea mochi that sharpens quiet curiosity.",
    cost: 22,
    energyBoost: 16,
    happinessBoost: 12,
    personalityBoost: { curiosity: 2, discipline: 1 },
    color: "#3A7D5C",
    badge: "MM",
  },
  {
    id: "starfruit_tart",
    name: "Starfruit Tart",
    description: "Zesty citrus pastry that sparks playful energy.",
    cost: 28,
    energyBoost: 18,
    happinessBoost: 18,
    personalityBoost: { playfulness: 2, confidence: 1 },
    color: "#E09F3E",
    badge: "ST",
  },
  {
    id: "cosmic_berry",
    name: "Cosmic Berry",
    description: "Rare indigo berry prized by late-night scholars.",
    cost: 40,
    energyBoost: 28,
    happinessBoost: 22,
    personalityBoost: { curiosity: 2, confidence: 2 },
    color: "#4A5D8F",
    badge: "CB",
  },
];

export const DECOR_CATALOG: DecorItem[] = [
  {
    id: "cozy_rug",
    name: "Woven Study Rug",
    description: "Soft sage & cream rug grounding KIBO's sanctuary.",
    cost: 0,
    slot: "floor",
    personalityHint: "Starter comfort",
  },
  {
    id: "bonsai_sapling",
    name: "Ginkgo Bonsai",
    description: "Miniature tree symbolizing steady daily growth.",
    cost: 65,
    slot: "desk",
    personalityHint: "+Discipline aura",
  },
  {
    id: "brass_telescope",
    name: "Brass Telescope",
    description: "Points toward distant constellations by the window.",
    cost: 90,
    slot: "window",
    personalityHint: "+Curiosity aura",
  },
  {
    id: "star_mobile",
    name: "Celestial Mobile",
    description: "Gentle hanging brass moons and origami stars.",
    cost: 80,
    slot: "ceiling",
    personalityHint: "+Playfulness aura",
  },
  {
    id: "scholar_books",
    name: "Annotated Folio Stack",
    description: "Ribbons, bookmarks, and handwritten margin notes.",
    cost: 70,
    slot: "shelf",
    personalityHint: "+Confidence aura",
  },
  {
    id: "paper_lanterns",
    name: "Warm Paper Lanterns",
    description: "Soft amber paper lanterns glowing along the wall.",
    cost: 110,
    slot: "ceiling",
    personalityHint: "+Friendliness aura",
  },
  {
    id: "crystal_terrarium",
    name: "Moss Terrarium",
    description: "Self-sustaining glass garden with tiny fern fronds.",
    cost: 95,
    slot: "shelf",
    personalityHint: "+Curiosity aura",
  },
];

const BASE_ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    code: "first_study",
    title: "First Page Turned",
    description: "Complete your very first recorded study session.",
    category: "study",
    rewardPoints: 35,
  },
  {
    code: "deep_focus_25",
    title: "Deep Focus",
    description: "Finish a single study session of 25 minutes or longer.",
    category: "study",
    rewardPoints: 45,
  },
  {
    code: "century_scholar",
    title: "100 Minutes of Craft",
    description: "Accumulate 100 total minutes of real study time.",
    category: "study",
    rewardPoints: 60,
  },
  {
    code: "subject_explorer",
    title: "Renaissance Mind",
    description: "Study at least 3 distinct subjects.",
    category: "study",
    rewardPoints: 50,
  },
  {
    code: "streak_3",
    title: "Three-Day Rhythm",
    description: "Maintain a 3-day study streak with KIBO.",
    category: "streak",
    rewardPoints: 55,
  },
  {
    code: "streak_7",
    title: "Weekly Constellation",
    description: "Reach a 7-day study streak.",
    category: "streak",
    rewardPoints: 100,
  },
  {
    code: "goal_crusher",
    title: "Milestone Met",
    description: "Complete a personal learning goal.",
    category: "study",
    rewardPoints: 60,
  },
  {
    code: "treat_friend",
    title: "Warm Hospitality",
    description: "Feed KIBO 3 treats.",
    category: "pet",
    rewardPoints: 30,
  },
  {
    code: "dream_keeper",
    title: "Rest & Renewal",
    description: "Tuck KIBO in to sleep and wake up rested.",
    category: "pet",
    rewardPoints: 25,
  },
  {
    code: "game_spark",
    title: "Sharp Mind",
    description: "Complete your first cognitive mini-game.",
    category: "game",
    rewardPoints: 35,
  },
  {
    code: "polymath_player",
    title: "Cognitive Explorer",
    description: "Play at least 3 different cognitive mini-games.",
    category: "game",
    rewardPoints: 65,
  },
  {
    code: "mission_hero",
    title: "Daily Pathfinder",
    description: "Claim rewards for 3 Smart Daily Missions.",
    category: "mission",
    rewardPoints: 50,
  },
  {
    code: "room_curator",
    title: "Sanctuary Curator",
    description: "Unlock 3 decorative elements for KIBO's room.",
    category: "world",
    rewardPoints: 45,
  },
];

const KIBO2_ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    code: "first_boss",
    title: "Guardian Defeated",
    description: "Win your first subject boss battle.",
    category: "game",
    rewardPoints: 60,
  },
  {
    code: "boss_slayer",
    title: "Boss Slayer",
    description: "Win five boss battles.",
    category: "game",
    rewardPoints: 100,
  },
  {
    code: "revision_keeper",
    title: "Revision Keeper",
    description: "Complete ten spaced-repetition reviews.",
    category: "study",
    rewardPoints: 70,
  },
  {
    code: "topic_master",
    title: "Topic Mastery",
    description: "Master three topics with consistent recall.",
    category: "study",
    rewardPoints: 80,
  },
  {
    code: "world_explorer",
    title: "World Explorer",
    description: "Unlock three locations in KIBO's world.",
    category: "world",
    rewardPoints: 50,
  },
  {
    code: "accessory_collector",
    title: "Wardrobe Started",
    description: "Earn two accessories for KIBO.",
    category: "world",
    rewardPoints: 40,
  },
];

/** Full catalogue: original KIBO achievements plus KIBO 2.0 additions. */
export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  ...BASE_ACHIEVEMENT_CATALOG,
  ...KIBO2_ACHIEVEMENT_CATALOG,
];

export const DEFAULT_SUBJECTS = [
  { name: "Mathematics", color: "#4A5D8F", icon: "compass", weeklyTargetMinutes: 120 },
  { name: "Computer Science", color: "#3A7D5C", icon: "code", weeklyTargetMinutes: 120 },
  { name: "Literature", color: "#C26D4A", icon: "book", weeklyTargetMinutes: 90 },
  { name: "Biology", color: "#5E8B7E", icon: "leaf", weeklyTargetMinutes: 90 },
];

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTimeOfDayBucket(
  date: Date = new Date(),
  override: "auto" | "morning" | "afternoon" | "evening" | "night" = "auto"
): "morning" | "afternoon" | "evening" | "night" {
  if (override !== "auto") return override;
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}
