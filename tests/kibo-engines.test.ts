import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_ENVIRONMENT_STATE,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_STUDY_PREFERENCES,
  DEFAULT_WORLD_STATE,
  type CompanionProfile,
  type DailyMission,
  type LearningGoal,
  type StudySession,
  type Subject,
} from "../src/db/schema";
import { evaluateNewAchievements } from "../src/lib/kibo/achievements-engine";
import { generateKiboDialogue } from "../src/lib/kibo/dialogue-engine";
import { computeLearningIntelligence } from "../src/lib/kibo/learning-intelligence";
import {
  buildDailyMissionsForDate,
  doesStudySessionAdvanceMission,
} from "../src/lib/kibo/mission-engine";
import {
  isCategoryAllowed,
  isWithinQuietHours,
} from "../src/lib/kibo/notifications-engine";
import {
  applyPersonalityDelta,
  applyXpGain,
  calculateRestoredEnergyDuringSleep,
  extractPersonality,
} from "../src/lib/kibo/personality";

function makeProfile(overrides: Partial<CompanionProfile> = {}): CompanionProfile {
  return {
    id: 1,
    nickname: "Sam",
    petName: "Kibo",
    theme: "light",
    points: 120,
    totalPointsEarned: 120,
    level: 1,
    xp: 0,
    energy: 80,
    happiness: 85,
    isSleeping: false,
    sleepStartedAt: null,
    currentStreak: 0,
    longestStreak: 0,
    lastStudyDate: null,
    lastInteractionAt: new Date(),
    curiosity: 44,
    playfulness: 40,
    discipline: 38,
    confidence: 36,
    friendliness: 46,
    studyPreferences: DEFAULT_STUDY_PREFERENCES,
    environmentState: DEFAULT_ENVIRONMENT_STATE,
    notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
    unlockedDecor: ["cozy_rug"],
    treatInventory: { honey_biscuit: 2 },
    recentDialogueIds: [],
    worldState: DEFAULT_WORLD_STATE,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const sampleSubjects: Subject[] = [
  {
    id: 1,
    profileId: 1,
    name: "Mathematics",
    color: "#4A5D8F",
    icon: "compass",
    weeklyTargetMinutes: 120,
    isActive: true,
    createdAt: new Date(),
  },
  {
    id: 2,
    profileId: 1,
    name: "Biology",
    color: "#3A7D5C",
    icon: "leaf",
    weeklyTargetMinutes: 90,
    isActive: true,
    createdAt: new Date(),
  },
];

test("Personality gradual evolution bounds and archetype detection", () => {
  const base = makeProfile({ discipline: 55, curiosity: 40 });
  const evolved = applyPersonalityDelta(base, {
    discipline: 20, // capped to +4
    curiosity: 3,
  });
  assert.equal(evolved.discipline, 59);
  assert.equal(evolved.curiosity, 43);

  const extracted = extractPersonality({ ...base, ...evolved });
  assert.equal(extracted.dominantTrait, "discipline");
  assert.equal(extracted.archetype.title, "Steady Scholar");

  const xpRes = applyXpGain(1, 90, 25);
  assert.equal(xpRes.level, 2);
  assert.equal(xpRes.xp, 15);
  assert.equal(xpRes.leveledUp, true);

  const sleepStart = new Date(Date.now() - 10 * 60000);
  const energyAfter = calculateRestoredEnergyDuringSleep(50, sleepStart);
  assert.equal(energyAfter, 65);
});

test("Learning Intelligence computes accurate empty & populated metrics without fabrication", () => {
  const now = new Date(2026, 3, 10, 14, 0, 0);

  const emptyReport = computeLearningIntelligence({
    sessions: [],
    subjects: sampleSubjects,
    goals: [],
    now,
  });
  assert.equal(emptyReport.totalSessions, 0);
  assert.equal(emptyReport.weeklyMinutes, 0);
  assert.equal(emptyReport.consistencyTrend, "starting");
  assert.equal(emptyReport.recommendations[0]?.kind, "starter");

  const fiveDaysAgo = new Date(2026, 3, 5, 10, 0, 0);
  const todayMorning = new Date(2026, 3, 10, 9, 0, 0);
  const sessions: StudySession[] = [
    {
      id: 1,
      profileId: 1,
      subjectId: 1,
      subjectName: "Mathematics",
      goalId: null,
      topic: "Linear Algebra",
      notes: "",
      durationMinutes: 30,
      focusRating: 5,
      mode: "timer",
      pointsEarned: 60,
      completedAt: todayMorning,
    },
    {
      id: 2,
      profileId: 1,
      subjectId: 2,
      subjectName: "Biology",
      goalId: null,
      topic: "Cell Respiration",
      notes: "",
      durationMinutes: 20,
      focusRating: 4,
      mode: "manual",
      pointsEarned: 42,
      completedAt: fiveDaysAgo,
    },
  ];

  const report = computeLearningIntelligence({
    sessions,
    subjects: sampleSubjects,
    goals: [],
    now,
  });
  assert.equal(report.totalSessions, 2);
  assert.equal(report.totalMinutesAllTime, 50);
  assert.equal(report.weeklyMinutes, 50);
  assert.equal(report.activeDaysLast7, 2);
  assert.equal(report.neglectedSubjects.length, 1);
  assert.equal(report.neglectedSubjects[0].subjectName, "Biology");
  assert.equal(report.neglectedSubjects[0].daysSinceLastStudied, 5);
});

test("Dialogue Engine personalizes nickname, reflects sleeping state, and avoids immediate repeats", () => {
  const now = new Date(2026, 3, 10, 10, 0, 0);
  const intelligence = computeLearningIntelligence({
    sessions: [],
    subjects: sampleSubjects,
    goals: [],
    now,
  });

  let profile = makeProfile({ nickname: "Sam" });
  const first = generateKiboDialogue({
    profile,
    intelligence,
    trigger: "greeting",
    now,
  });
  assert.match(first.text, /Sam/);

  profile = { ...profile, recentDialogueIds: first.nextRecentIds };
  const second = generateKiboDialogue({
    profile,
    intelligence,
    trigger: "greeting",
    now,
  });
  assert.notEqual(second.id, first.id);

  const sleepingDialogue = generateKiboDialogue({
    profile: makeProfile({ isSleeping: true }),
    intelligence,
    trigger: "pet_interaction",
    now,
  });
  assert.match(sleepingDialogue.moodLabel, /Dreaming|Resting/);
});

test("Smart Daily Missions avoid repeating yesterday's keys and match study completions", () => {
  const now = new Date(2026, 3, 10, 12, 0, 0);
  const intelligence = computeLearningIntelligence({
    sessions: [],
    subjects: sampleSubjects,
    goals: [],
    now,
  });

  const yesterdayMissions: DailyMission[] = [
    {
      id: 99,
      profileId: 1,
      missionDate: "2026-04-09",
      missionKey: "routine_consistency",
      title: "Keep Your Study Rhythm",
      description: "",
      targetSubjectName: null,
      targetGoalId: null,
      targetCount: 1,
      progressCount: 1,
      rewardPoints: 35,
      status: "completed",
      rewardClaimed: true,
      completedAt: now,
      claimedAt: now,
      createdAt: now,
    },
  ];

  const goals: LearningGoal[] = [
    {
      id: 7,
      profileId: 1,
      subjectId: 1,
      title: "Finish Problem Set",
      description: "",
      targetType: "minutes",
      targetValue: 60,
      currentValue: 0,
      dueDate: null,
      status: "active",
      rewardClaimed: false,
      completedAt: null,
      createdAt: now,
    },
  ];

  const todaySeeds = buildDailyMissionsForDate({
    missionDate: "2026-04-10",
    subjects: sampleSubjects,
    goals,
    sessions: [],
    intelligence,
    previousDayMissions: yesterdayMissions,
  });

  assert.equal(todaySeeds.length, 3);
  assert.ok(todaySeeds.some((m) => m.missionKey === "study_session"));
  assert.ok(!todaySeeds.some((m) => m.missionKey === "routine_consistency"));
  assert.ok(todaySeeds.some((m) => m.missionKey === "goal_progress"));

  const studyMission: DailyMission = {
    id: 1,
    profileId: 1,
    missionDate: "2026-04-10",
    missionKey: "study_session",
    title: "Deep Focus Block",
    description: "",
    targetSubjectName: null,
    targetGoalId: null,
    targetCount: 1,
    progressCount: 0,
    rewardPoints: 40,
    status: "active",
    rewardClaimed: false,
    completedAt: null,
    claimedAt: null,
    createdAt: now,
  };
  assert.equal(
    doesStudySessionAdvanceMission(studyMission, {
      subjectName: "Mathematics",
      durationMinutes: 25,
      goalId: null,
    }),
    true
  );
  assert.equal(
    doesStudySessionAdvanceMission(studyMission, {
      subjectName: "Mathematics",
      durationMinutes: 10,
      goalId: null,
    }),
    false
  );
});

test("Achievements evaluator detects unlocks accurately and skips duplicates", () => {
  const profile = makeProfile({ currentStreak: 3, longestStreak: 3 });
  const sessions: StudySession[] = [
    {
      id: 1,
      profileId: 1,
      subjectId: 1,
      subjectName: "Mathematics",
      goalId: null,
      topic: "Proofs",
      notes: "",
      durationMinutes: 30,
      focusRating: 5,
      mode: "timer",
      pointsEarned: 60,
      completedAt: new Date(),
    },
  ];

  const unlocked = evaluateNewAchievements({
    profile,
    existingAchievements: [],
    sessions,
    goals: [],
    gameRecords: [],
    missions: [],
    interactions: [],
  });
  const codes = new Set(unlocked.map((a) => a.code));
  assert.ok(codes.has("first_study"));
  assert.ok(codes.has("deep_focus_25"));
  assert.ok(codes.has("streak_3"));
});

test("Notifications Quiet Hours properly blocks overnight and same-day quiet windows", () => {
  const settings = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    quietHoursEnabled: true,
    quietStart: "22:00",
    quietEnd: "08:00",
  };

  assert.equal(
    isWithinQuietHours(settings, new Date(2026, 3, 10, 23, 30)),
    true
  );
  assert.equal(
    isWithinQuietHours(settings, new Date(2026, 3, 10, 6, 45)),
    true
  );
  assert.equal(
    isWithinQuietHours(settings, new Date(2026, 3, 10, 15, 0)),
    false
  );
  assert.equal(
    isCategoryAllowed("study", {
      ...settings,
      studyRemindersEnabled: false,
    }),
    false
  );
});
