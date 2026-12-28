import type {
  DailyMission,
  LearningGoal,
  StudySession,
  Subject,
} from "@/db/schema";
import type { LearningIntelligenceReport } from "./learning-intelligence";

export interface GeneratedMissionSeed {
  missionDate: string;
  missionKey: string;
  title: string;
  description: string;
  targetSubjectName: string | null;
  targetGoalId: number | null;
  targetCount: number;
  rewardPoints: number;
}

export function buildDailyMissionsForDate(params: {
  missionDate: string;
  subjects: Subject[];
  goals: LearningGoal[];
  sessions: StudySession[];
  intelligence: LearningIntelligenceReport;
  previousDayMissions: DailyMission[];
  /** KIBO 2.0: number of topics currently overdue for spaced revision. */
  overdueTopics?: number;
  /** KIBO 2.0: whether at least one subject has a boss battle question bank. */
  bossAvailable?: boolean;
}): GeneratedMissionSeed[] {
  const activeSubjects = params.subjects.filter((s) => s.isActive);
  const activeGoals = params.goals.filter((g) => g.status === "active");
  const prevKeys = new Set(params.previousDayMissions.map((m) => m.missionKey));
  const prevSubjects = new Set(
    params.previousDayMissions
      .map((m) => m.targetSubjectName?.toLowerCase())
      .filter(Boolean)
  );

  const candidates: GeneratedMissionSeed[] = [];

  // 1. Core study session / routine consistency
  if (!prevKeys.has("routine_consistency")) {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "routine_consistency",
      title: "Keep Your Study Rhythm",
      description:
        "Complete 1 focused study session (10+ min) today to nourish your learning routine.",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 35,
    });
  } else {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "study_session",
      title: "Deep Focus Block",
      description: "Complete a 20+ minute study session in any subject.",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 40,
    });
  }

  // 1b. KIBO 2.0 spaced-repetition mission, driven by real overdue topics
  if ((params.overdueTopics ?? 0) > 0 && !prevKeys.has("revise_overdue")) {
    const count = params.overdueTopics ?? 0;
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "revise_overdue",
      title: "Revisit an Overdue Memory",
      description: `${count} topic${count === 1 ? " is" : "s are"} due for revision. Complete one review in the Revision Center.`,
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 45,
    });
  }

  // 2. Revise neglected or previously studied subject (avoiding yesterday's target subject)
  const neglected = params.intelligence.neglectedSubjects.find(
    (n) => !prevSubjects.has(n.subjectName.toLowerCase())
  ) ?? params.intelligence.neglectedSubjects[0];

  if (neglected) {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "revise_neglected",
      title: `Revisit ${neglected.subjectName}`,
      description: `Spend a session refreshing ${neglected.subjectName} so it stays vivid in memory.`,
      targetSubjectName: neglected.subjectName,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 45,
    });
  } else if (activeSubjects.length > 0) {
    // Pick a subject not targeted yesterday
    const freshSubject =
      activeSubjects.find((s) => !prevSubjects.has(s.name.toLowerCase())) ??
      activeSubjects[0];
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "explore_subject",
      title: `Explore ${freshSubject.name}`,
      description: `Log a dedicated study session in ${freshSubject.name}.`,
      targetSubjectName: freshSubject.name,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 40,
    });
  }

  // 3. Personal learning goal mission OR cognitive play / care balance
  if (activeGoals.length > 0 && !prevKeys.has("goal_progress")) {
    const goal = activeGoals[0];
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "goal_progress",
      title: `Advance "${goal.title}"`,
      description:
        "Log a study session linked to your active learning goal.",
      targetSubjectName: null,
      targetGoalId: goal.id,
      targetCount: 1,
      rewardPoints: 45,
    });
  } else if (params.bossAvailable && !prevKeys.has("boss_challenge")) {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "boss_challenge",
      title: "Defeat a Guardian",
      description:
        "Win a subject boss battle in the Battle Arena. Hints and simpler explanations are always available.",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 50,
    });
  } else if (!prevKeys.has("cognitive_play")) {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "cognitive_play",
      title: "Cognitive Warm-Up",
      description:
        "Complete 1 mini-game round in the Arcade to stretch memory, pattern, math, or vocabulary skills.",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      rewardPoints: 30,
    });
  } else {
    candidates.push({
      missionDate: params.missionDate,
      missionKey: "companion_bond",
      title: "Care for KIBO",
      description:
        "Check in with KIBO by petting, playing, or sharing a treat in the Sanctuary.",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 2,
      rewardPoints: 25,
    });
  }

  // Ensure exactly 3 distinct missions
  const unique: GeneratedMissionSeed[] = [];
  const seenKeys = new Set<string>();
  for (const item of candidates) {
    if (!seenKeys.has(item.missionKey)) {
      seenKeys.add(item.missionKey);
      unique.push(item);
    }
  }

  return unique.slice(0, 3);
}

export function doesStudySessionAdvanceMission(
  mission: DailyMission,
  session: {
    subjectName: string;
    durationMinutes: number;
    goalId: number | null;
  }
): boolean {
  if (mission.status === "completed") return false;

  switch (mission.missionKey) {
    case "routine_consistency":
      return session.durationMinutes >= 5;
    case "study_session":
      return session.durationMinutes >= 20;
    case "revise_neglected":
    case "explore_subject":
      return (
        !!mission.targetSubjectName &&
        session.subjectName.toLowerCase() ===
          mission.targetSubjectName.toLowerCase()
      );
    case "goal_progress":
      if (mission.targetGoalId && session.goalId === mission.targetGoalId) {
        return true;
      }
      return session.durationMinutes >= 10 && session.goalId !== null;
    default:
      return false;
  }
}
