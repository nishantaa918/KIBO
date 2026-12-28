import type {
  Achievement,
  CompanionProfile,
  DailyMission,
  GameRecord,
  LearningGoal,
  PetInteraction,
  StudySession,
} from "@/db/schema";
import { ACHIEVEMENT_CATALOG, type AchievementDefinition } from "./constants";

/** Aggregate Study Brain / world statistics used by KIBO 2.0 achievements. */
export interface BrainStats {
  bossWins: number;
  reviewsDone: number;
  masteredTopics: number;
  locationsUnlocked: number;
  accessoriesOwned: number;
}

const EMPTY_BRAIN_STATS: BrainStats = {
  bossWins: 0,
  reviewsDone: 0,
  masteredTopics: 0,
  locationsUnlocked: 0,
  accessoriesOwned: 0,
};

export function evaluateNewAchievements(params: {
  profile: CompanionProfile;
  existingAchievements: Achievement[];
  sessions: StudySession[];
  goals: LearningGoal[];
  gameRecords: GameRecord[];
  missions: DailyMission[];
  interactions: PetInteraction[];
  brain?: BrainStats;
}): AchievementDefinition[] {
  const unlockedCodes = new Set(params.existingAchievements.map((a) => a.code));
  const brain = params.brain ?? EMPTY_BRAIN_STATS;
  const totalMinutes = params.sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const distinctSubjects = new Set(
    params.sessions.map((s) => s.subjectName.toLowerCase())
  ).size;
  const distinctGames = new Set(params.gameRecords.map((g) => g.gameType)).size;
  const treatCount = params.interactions.filter((i) => i.type === "treat").length;
  const sleptCount = params.interactions.filter((i) => i.type === "sleep").length;
  const wokenCount = params.interactions.filter((i) => i.type === "wake").length;
  const claimedMissions = params.missions.filter((m) => m.rewardClaimed).length;
  const completedGoals = params.goals.filter((g) => g.status === "completed").length;
  const unlockedDecorCount = Array.isArray(params.profile.unlockedDecor)
    ? params.profile.unlockedDecor.length
    : 1;

  const conditionMap: Record<string, boolean> = {
    first_study: params.sessions.length >= 1,
    deep_focus_25: params.sessions.some((s) => s.durationMinutes >= 25),
    century_scholar: totalMinutes >= 100,
    subject_explorer: distinctSubjects >= 3,
    streak_3: params.profile.longestStreak >= 3 || params.profile.currentStreak >= 3,
    streak_7: params.profile.longestStreak >= 7 || params.profile.currentStreak >= 7,
    goal_crusher: completedGoals >= 1,
    treat_friend: treatCount >= 3,
    dream_keeper: sleptCount >= 1 && wokenCount >= 1,
    game_spark: params.gameRecords.length >= 1,
    polymath_player: distinctGames >= 3,
    mission_hero: claimedMissions >= 3,
    room_curator: unlockedDecorCount >= 3,
    // KIBO 2.0
    first_boss: brain.bossWins >= 1,
    boss_slayer: brain.bossWins >= 5,
    revision_keeper: brain.reviewsDone >= 10,
    topic_master: brain.masteredTopics >= 3,
    world_explorer: brain.locationsUnlocked >= 3,
    accessory_collector: brain.accessoriesOwned >= 2,
  };

  return ACHIEVEMENT_CATALOG.filter(
    (def) => !unlockedCodes.has(def.code) && conditionMap[def.code] === true
  );
}
