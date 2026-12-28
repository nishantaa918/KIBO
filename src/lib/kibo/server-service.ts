import crypto from "crypto";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  companionProfiles,
  dailyMissions,
  gameRecords,
  learningGoals,
  notificationsLog,
  petInteractions,
  rewardClaims,
  studySessions,
  subjects,
  topics,
  topicReviews,
  bossBattles,
  type Achievement,
  type CompanionProfile,
  type DailyMission,
  type EnvironmentState,
  type GameRecord,
  type LearningGoal,
  type NotificationItem,
  type NotificationSettings,
  type PetInteraction,
  type StudyPreferences,
  type StudySession,
  type Subject,
} from "@/db/schema";
import { evaluateNewAchievements } from "./achievements-engine";
import { bankForSubject } from "../kibo2/question-bank";
import {
  DECOR_CATALOG,
  DEFAULT_SUBJECTS,
  TREAT_CATALOG,
  formatLocalDateKey,
  type AchievementDefinition,
  type PersonalityDimension,
} from "./constants";
import { generateKiboDialogue, type DialogueResponse, type DialogueTrigger } from "./dialogue-engine";
import {
  computeLearningIntelligence,
  type LearningIntelligenceReport,
} from "./learning-intelligence";
import {
  buildDailyMissionsForDate,
  doesStudySessionAdvanceMission,
} from "./mission-engine";
import {
  isCategoryAllowed,
  isReminderTimeDue,
  isWithinQuietHours,
} from "./notifications-engine";
import {
  applyPersonalityDelta,
  applyXpGain,
  calculateRestoredEnergyDuringSleep,
  clampScore,
  extractPersonality,
  type PersonalityProfile,
} from "./personality";

const TOKEN_SECRET = process.env.KIBO_TOKEN_SECRET;
const SIGNING_SECRET =
  TOKEN_SECRET || "kibo-local-development-only-secret";

if (process.env.NODE_ENV === "production" && !TOKEN_SECRET) {
  throw new Error("KIBO_TOKEN_SECRET is required in production.");
}

export interface FullCompanionSnapshot {
  profile: CompanionProfile;
  personality: PersonalityProfile;
  subjects: Subject[];
  goals: LearningGoal[];
  sessions: StudySession[];
  todayMissions: DailyMission[];
  missionHistory: Array<{
    date: string;
    missions: DailyMission[];
  }>;
  achievements: Achievement[];
  interactions: PetInteraction[];
  gameRecords: GameRecord[];
  notifications: NotificationItem[];
  intelligence: LearningIntelligenceReport;
  dialogue: DialogueResponse;
  quietHoursActive: boolean;
}

export function createSignedGameToken(
  gameType: string,
  difficulty: string
): string {
  const nonce = crypto.randomUUID();
  const issuedAt = Date.now();
  const payload = `${nonce}.${gameType}.${difficulty}.${issuedAt}`;
  const sig = crypto
    .createHmac("sha256", SIGNING_SECRET)
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySignedGameToken(
  token: string,
  gameType: string,
  difficulty: string
): boolean {
  const parts = token.split(".");
  if (parts.length !== 5) return false;
  const [nonce, tType, tDiff, issuedAtStr, sig] = parts;
  if (!nonce || tType !== gameType || tDiff !== difficulty) return false;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return false;
  // Valid for 2 hours
  if (Date.now() - issuedAt > 2 * 60 * 60 * 1000) return false;
  const payload = `${nonce}.${tType}.${tDiff}.${issuedAtStr}`;
  const expectedSig = crypto
    .createHmac("sha256", SIGNING_SECRET)
    .update(payload)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(
      Buffer.from(sig, "utf8"),
      Buffer.from(expectedSig, "utf8")
    );
  } catch {
    return false;
  }
}

async function createNotificationIfAllowed(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db,
  profile: CompanionProfile,
  params: {
    category: "study" | "mission" | "achievement" | "routine";
    title: string;
    message: string;
    dedupeKey: string;
    bypassQuietHours?: boolean;
  }
): Promise<NotificationItem | null> {
  const settings = profile.notificationSettings;
  if (!isCategoryAllowed(params.category, settings)) return null;
  if (!params.bypassQuietHours && isWithinQuietHours(settings)) return null;

  const existing = await tx
    .select()
    .from(notificationsLog)
    .where(
      and(
        eq(notificationsLog.profileId, profile.id),
        eq(notificationsLog.dedupeKey, params.dedupeKey)
      )
    )
    .limit(1);

  if (existing.length > 0) return null;

  const [inserted] = await tx
    .insert(notificationsLog)
    .values({
      profileId: profile.id,
      category: params.category,
      title: params.title,
      message: params.message,
      dedupeKey: params.dedupeKey,
    })
    .returning();

  return inserted ?? null;
}

export async function ensureProfileSeeded(): Promise<CompanionProfile> {
  // The private beta has one canonical profile. Serialize first-run creation so
  // simultaneous SSR/API requests cannot seed two profiles for the same owner.
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(731904221)`);

    const existing = await tx
      .select()
      .from(companionProfiles)
      .orderBy(asc(companionProfiles.id))
      .limit(1);
    if (existing.length > 0) return existing[0];

    const [created] = await tx
      .insert(companionProfiles)
      .values({
        petName: "Kibo",
        points: 120,
        totalPointsEarned: 120,
      })
      .returning();

    await tx.insert(subjects).values(
      DEFAULT_SUBJECTS.map((s) => ({
        profileId: created.id,
        name: s.name,
        color: s.color,
        icon: s.icon,
        weeklyTargetMinutes: s.weeklyTargetMinutes,
      }))
    );

    await tx.insert(petInteractions).values({
      profileId: created.id,
      type: "milestone",
      summary: "KIBO settled into your study sanctuary.",
      pointsDelta: 0,
    });

    return created;
  });
}

async function ensureTodayMissions(
  profileId: number,
  todayKey: string,
  allSubjects: Subject[],
  allGoals: LearningGoal[],
  allSessions: StudySession[],
  intelligence: LearningIntelligenceReport
): Promise<DailyMission[]> {
  const allMissions = await db
    .select()
    .from(dailyMissions)
    .where(eq(dailyMissions.profileId, profileId))
    .orderBy(desc(dailyMissions.missionDate), dailyMissions.id);

  const todayExisting = allMissions.filter((m) => m.missionDate === todayKey);
  if (todayExisting.length > 0) {
    return allMissions;
  }

  const prevDates = allMissions
    .map((m) => m.missionDate)
    .filter((d) => d < todayKey);
  const latestPrevDate = prevDates[0];
  const previousDayMissions = latestPrevDate
    ? allMissions.filter((m) => m.missionDate === latestPrevDate)
    : [];

  // KIBO 2.0: missions reflect real overdue revisions and battle availability.
  const overdueRows = await db
    .select({ id: topics.id })
    .from(topics)
    .where(
      and(eq(topics.profileId, profileId), lte(topics.nextReviewAt, new Date()))
    );
  const bossAvailable = allSubjects.some((s) => bankForSubject(s.name).length >= 3);

  const seeds = buildDailyMissionsForDate({
    overdueTopics: overdueRows.length,
    bossAvailable,
    missionDate: todayKey,
    subjects: allSubjects,
    goals: allGoals,
    sessions: allSessions,
    intelligence,
    previousDayMissions,
  });

  if (seeds.length > 0) {
    await db.insert(dailyMissions).values(
      seeds.map((s) => ({
        profileId,
        missionDate: s.missionDate,
        missionKey: s.missionKey,
        title: s.title,
        description: s.description,
        targetSubjectName: s.targetSubjectName,
        targetGoalId: s.targetGoalId,
        targetCount: s.targetCount,
        rewardPoints: s.rewardPoints,
      }))
    );
  }

  return await db
    .select()
    .from(dailyMissions)
    .where(eq(dailyMissions.profileId, profileId))
    .orderBy(desc(dailyMissions.missionDate), dailyMissions.id);
}

export async function syncAchievementsAndNotify(profileId: number): Promise<{
  newlyUnlocked: AchievementDefinition[];
  pointsAdded: number;
}> {
  return await db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profileId))
      .limit(1);

    if (!profile) return { newlyUnlocked: [], pointsAdded: 0 };

    const [
      existingAch,
      allSessions,
      allGoals,
      allGames,
      allMissions,
      allInteractions,
    ] = await Promise.all([
      tx
        .select()
        .from(achievements)
        .where(eq(achievements.profileId, profileId)),
      tx
        .select()
        .from(studySessions)
        .where(eq(studySessions.profileId, profileId)),
      tx
        .select()
        .from(learningGoals)
        .where(eq(learningGoals.profileId, profileId)),
      tx
        .select()
        .from(gameRecords)
        .where(eq(gameRecords.profileId, profileId)),
      tx
        .select()
        .from(dailyMissions)
        .where(eq(dailyMissions.profileId, profileId)),
      tx
        .select()
        .from(petInteractions)
        .where(eq(petInteractions.profileId, profileId)),
    ]);

    const bossWinRows = await tx
      .select({ id: bossBattles.id })
      .from(bossBattles)
      .where(
        and(eq(bossBattles.profileId, profileId), eq(bossBattles.status, "won"))
      );
    const reviewRows = await tx
      .select({ id: topicReviews.id })
      .from(topicReviews)
      .where(eq(topicReviews.profileId, profileId));
    const masteredRows = await tx
      .select({ id: topics.id })
      .from(topics)
      .where(
        and(eq(topics.profileId, profileId), eq(topics.status, "mastered"))
      );
    const brainStats = {
      bossWins: bossWinRows.length,
      reviewsDone: reviewRows.length,
      masteredTopics: masteredRows.length,
      locationsUnlocked: profile.worldState.locations.length,
      accessoriesOwned: profile.worldState.accessories.length,
    };

    const candidates = evaluateNewAchievements({
      brain: brainStats,
      profile,
      existingAchievements: existingAch,
      sessions: allSessions,
      goals: allGoals,
      gameRecords: allGames,
      missions: allMissions,
      interactions: allInteractions,
    });

    if (candidates.length === 0) {
      return { newlyUnlocked: [], pointsAdded: 0 };
    }

    let pointsAdded = 0;
    const unlockedNow: AchievementDefinition[] = [];

    for (const def of candidates) {
      const claimKey = `achievement:${profileId}:${def.code}`;
      const insertedClaim = await tx
        .insert(rewardClaims)
        .values({
          profileId,
          claimKey,
          source: "achievement",
          pointsAwarded: def.rewardPoints,
        })
        .onConflictDoNothing()
        .returning();

      if (insertedClaim.length === 0) continue;

      await tx
        .insert(achievements)
        .values({
          profileId,
          code: def.code,
          title: def.title,
          description: def.description,
          category: def.category,
          rewardPoints: def.rewardPoints,
        })
        .onConflictDoNothing();

      await tx.insert(petInteractions).values({
        profileId,
        type: "milestone",
        summary: `Unlocked achievement "${def.title}" (+${def.rewardPoints} pts)`,
        pointsDelta: def.rewardPoints,
        personalityDelta: { confidence: 2 },
      });

      await createNotificationIfAllowed(tx, profile, {
        category: "achievement",
        title: `Achievement Unlocked: ${def.title}`,
        message: `${def.description} (+${def.rewardPoints} pts)`,
        dedupeKey: `ach-${def.code}`,
      });

      pointsAdded += def.rewardPoints;
      unlockedNow.push(def);
    }

    if (pointsAdded > 0) {
      const xpResult = applyXpGain(profile.level, profile.xp, pointsAdded);
      const nextPers = applyPersonalityDelta(profile, {
        confidence: unlockedNow.length * 2,
      });

      await tx
        .update(companionProfiles)
        .set({
          points: profile.points + pointsAdded,
          totalPointsEarned: profile.totalPointsEarned + pointsAdded,
          level: xpResult.level,
          xp: xpResult.xp,
          ...nextPers,
          updatedAt: new Date(),
        })
        .where(eq(companionProfiles.id, profileId));
    }

    return { newlyUnlocked: unlockedNow, pointsAdded };
  });
}

export async function getFullCompanionSnapshot(options?: {
  trigger?: DialogueTrigger;
  dialogueOverride?: DialogueResponse;
}): Promise<FullCompanionSnapshot> {
  let profile = await ensureProfileSeeded();
  const now = new Date();
  const todayKey = formatLocalDateKey(now);

  // Smooth passive sleep restoration reflection
  if (profile.isSleeping && profile.sleepStartedAt) {
    const restored = calculateRestoredEnergyDuringSleep(
      profile.energy,
      profile.sleepStartedAt,
      now
    );
    if (restored > profile.energy) {
      const [updated] = await db
        .update(companionProfiles)
        .set({ energy: restored, updatedAt: now })
        .where(eq(companionProfiles.id, profile.id))
        .returning();
      if (updated) profile = updated;
    }
  }

  const [allSubjects, allGoals, allSessions] = await Promise.all([
    db
      .select()
      .from(subjects)
      .where(eq(subjects.profileId, profile.id))
      .orderBy(subjects.id),
    db
      .select()
      .from(learningGoals)
      .where(eq(learningGoals.profileId, profile.id))
      .orderBy(desc(learningGoals.createdAt)),
    db
      .select()
      .from(studySessions)
      .where(eq(studySessions.profileId, profile.id))
      .orderBy(desc(studySessions.completedAt)),
  ]);

  const intelligence = computeLearningIntelligence({
    sessions: allSessions,
    subjects: allSubjects,
    goals: allGoals,
    preferredDuration: profile.studyPreferences.preferredDuration,
    now,
  });

  const allMissions = await ensureTodayMissions(
    profile.id,
    todayKey,
    allSubjects,
    allGoals,
    allSessions,
    intelligence
  );

  // Evaluate subtle time-based study / mission reminders without spamming
  const todayMissions = allMissions.filter((m) => m.missionDate === todayKey);
  const completedTodayCount = todayMissions.filter(
    (m) => m.status === "completed"
  ).length;

  if (
    isReminderTimeDue(profile.notificationSettings.reminderTime, now) &&
    intelligence.daysSinceLastSession !== 0
  ) {
    await createNotificationIfAllowed(db, profile, {
      category: "study",
      title: "Gentle Study Check-in",
      message:
        intelligence.recommendations[0]?.title ||
        "Whenever you're ready, a short focus session awaits with KIBO.",
      dedupeKey: `study-reminder-${todayKey}`,
    });
  }

  if (
    todayMissions.length > 0 &&
    completedTodayCount < todayMissions.length &&
    now.getHours() >= 16
  ) {
    await createNotificationIfAllowed(db, profile, {
      category: "mission",
      title: "Daily Missions Available",
      message: `${todayMissions.length - completedTodayCount} Smart Daily Mission${todayMissions.length - completedTodayCount === 1 ? "" : "s"} remaining today.`,
      dedupeKey: `mission-reminder-${todayKey}`,
    });
  }

  const [allAchievements, allInteractions, allGameRecords, allNotifications] =
    await Promise.all([
      db
        .select()
        .from(achievements)
        .where(eq(achievements.profileId, profile.id))
        .orderBy(desc(achievements.unlockedAt)),
      db
        .select()
        .from(petInteractions)
        .where(eq(petInteractions.profileId, profile.id))
        .orderBy(desc(petInteractions.createdAt))
        .limit(40),
      db
        .select()
        .from(gameRecords)
        .where(eq(gameRecords.profileId, profile.id))
        .orderBy(desc(gameRecords.completedAt))
        .limit(30),
      db
        .select()
        .from(notificationsLog)
        .where(eq(notificationsLog.profileId, profile.id))
        .orderBy(desc(notificationsLog.createdAt))
        .limit(25),
    ]);

  // Group missions by date for history
  const historyMap = new Map<string, DailyMission[]>();
  for (const m of allMissions) {
    const arr = historyMap.get(m.missionDate) ?? [];
    arr.push(m);
    historyMap.set(m.missionDate, arr);
  }
  const missionHistory = Array.from(historyMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([date, missions]) => ({ date, missions }));

  // Auto-select context-aware greeting trigger if not explicitly passed
  let trigger: DialogueTrigger = options?.trigger ?? "greeting";
  if (!options?.trigger) {
    if (
      intelligence.daysSinceLastSession !== null &&
      intelligence.daysSinceLastSession >= 3
    ) {
      trigger = "inactivity_gentle";
    } else if (intelligence.neglectedSubjects.length > 0 && Math.random() < 0.35) {
      trigger = "neglected_subject";
    }
  }

  const dialogue =
    options?.dialogueOverride ??
    generateKiboDialogue({
      profile,
      intelligence,
      trigger,
      now,
    });

  if (!options?.dialogueOverride) {
    await db
      .update(companionProfiles)
      .set({ recentDialogueIds: dialogue.nextRecentIds })
      .where(eq(companionProfiles.id, profile.id));
    profile = { ...profile, recentDialogueIds: dialogue.nextRecentIds };
  }

  return {
    profile,
    personality: extractPersonality(profile),
    subjects: allSubjects,
    goals: allGoals,
    sessions: allSessions,
    todayMissions,
    missionHistory,
    achievements: allAchievements,
    interactions: allInteractions,
    gameRecords: allGameRecords,
    notifications: allNotifications,
    intelligence,
    dialogue,
    quietHoursActive: isWithinQuietHours(profile.notificationSettings, now),
  };
}

export async function updateCompanionSettings(input: {
  nickname?: string | null;
  petName?: string;
  theme?: "light" | "dark";
  studyPreferences?: Partial<StudyPreferences>;
  environmentState?: Partial<EnvironmentState>;
  notificationSettings?: Partial<NotificationSettings>;
}): Promise<FullCompanionSnapshot> {
  const profile = await ensureProfileSeeded();

  const nextNickname =
    input.nickname !== undefined
      ? input.nickname
        ? input.nickname.trim().slice(0, 32)
        : null
      : profile.nickname;

  const nextPetName =
    input.petName !== undefined && input.petName.trim()
      ? input.petName.trim().slice(0, 24)
      : profile.petName;

  const nextTheme =
    input.theme === "light" || input.theme === "dark"
      ? input.theme
      : profile.theme;

  const nextStudyPrefs: StudyPreferences = {
    ...profile.studyPreferences,
    ...(input.studyPreferences ?? {}),
  };

  const nextEnvState: EnvironmentState = {
    ...profile.environmentState,
    ...(input.environmentState ?? {}),
  };

  const nextNotifSettings: NotificationSettings = {
    ...profile.notificationSettings,
    ...(input.notificationSettings ?? {}),
  };

  const [updatedProfile] = await db
    .update(companionProfiles)
    .set({
      nickname: nextNickname,
      petName: nextPetName,
      theme: nextTheme,
      studyPreferences: nextStudyPrefs,
      environmentState: nextEnvState,
      notificationSettings: nextNotifSettings,
      updatedAt: new Date(),
    })
    .where(eq(companionProfiles.id, profile.id))
    .returning();

  console.info("Companion settings database update:", {
    profileId: profile.id,
    rowUpdated: Boolean(updatedProfile),
    nicknameUpdated: updatedProfile?.nickname === nextNickname,
    themeUpdated: updatedProfile?.theme === nextTheme,
  });

  if (!updatedProfile) {
    throw new Error("Companion settings update did not match a profile.");
  }

  return getFullCompanionSnapshot();
}

export async function recordStudySession(input: {
  subjectId?: number | null;
  subjectName?: string;
  goalId?: number | null;
  topic?: string;
  notes?: string;
  durationMinutes: number;
  focusRating: number;
  mode: "timer" | "manual";
}): Promise<{
  snapshot: FullCompanionSnapshot;
  session: StudySession;
  pointsEarned: number;
  newlyUnlockedAchievements: AchievementDefinition[];
}> {
  const profile = await ensureProfileSeeded();
  const now = new Date();
  const todayKey = formatLocalDateKey(now);

  const durationMinutes = clampScore(input.durationMinutes, 1, 240);
  const focusRating = clampScore(input.focusRating, 1, 5);

  const allSubjects = await db
    .select()
    .from(subjects)
    .where(eq(subjects.profileId, profile.id));

  const matchedSubject = input.subjectId
    ? allSubjects.find((s) => s.id === input.subjectId) ?? null
    : allSubjects.find(
        (s) =>
          input.subjectName &&
          s.name.toLowerCase() === input.subjectName.toLowerCase()
      ) ?? null;

  const resolvedSubjectName =
    matchedSubject?.name ??
    (input.subjectName?.trim() || allSubjects[0]?.name || "General Study");

  const pointsEarned = Math.max(
    10,
    Math.min(140, Math.round(durationMinutes * 1.5 + focusRating * 3))
  );

  // Calculate streak cleanly
  let nextStreak = profile.currentStreak;
  if (!profile.lastStudyDate) {
    nextStreak = 1;
  } else if (profile.lastStudyDate === todayKey) {
    nextStreak = Math.max(1, profile.currentStreak);
  } else {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayKey = formatLocalDateKey(yesterday);
    if (profile.lastStudyDate === yesterdayKey) {
      nextStreak = profile.currentStreak + 1;
    } else {
      nextStreak = 1;
    }
  }
  const nextLongest = Math.max(profile.longestStreak, nextStreak);

  let completedGoalTitle: string | undefined;

  const createdSession = await db.transaction(async (tx) => {
    const [freshProfile] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profile.id))
      .limit(1);

    const [inserted] = await tx
      .insert(studySessions)
      .values({
        profileId: profile.id,
        subjectId: matchedSubject?.id ?? null,
        subjectName: resolvedSubjectName,
        goalId: input.goalId ?? null,
        topic: (input.topic ?? "").trim().slice(0, 120),
        notes: (input.notes ?? "").trim().slice(0, 500),
        durationMinutes,
        focusRating,
        mode: input.mode,
        pointsEarned,
        completedAt: now,
      })
      .returning();

    // Update linked learning goal if present (or auto-match active subject goal)
    let resolvedGoalId = input.goalId ?? null;
    if (!resolvedGoalId && matchedSubject) {
      const subjectGoals = await tx
        .select()
        .from(learningGoals)
        .where(
          and(
            eq(learningGoals.profileId, profile.id),
            eq(learningGoals.subjectId, matchedSubject.id),
            eq(learningGoals.status, "active")
          )
        )
        .limit(1);
      if (subjectGoals.length > 0) {
        resolvedGoalId = subjectGoals[0].id;
      }
    }

    if (resolvedGoalId) {
      const [goal] = await tx
        .select()
        .from(learningGoals)
        .where(
          and(
            eq(learningGoals.id, resolvedGoalId),
            eq(learningGoals.profileId, profile.id)
          )
        )
        .limit(1);

      if (goal && goal.status === "active") {
        const increment = goal.targetType === "sessions" ? 1 : durationMinutes;
        const nextVal = goal.currentValue + increment;
        const isNowDone = nextVal >= goal.targetValue;

        await tx
          .update(learningGoals)
          .set({
            currentValue: nextVal,
            status: isNowDone ? "completed" : "active",
            completedAt: isNowDone ? now : null,
          })
          .where(eq(learningGoals.id, goal.id));

        if (isNowDone) {
          completedGoalTitle = goal.title;
          await tx.insert(petInteractions).values({
            profileId: profile.id,
            type: "milestone",
            summary: `Completed learning goal "${goal.title}"!`,
            personalityDelta: { confidence: 3, discipline: 2 },
          });
        }
      }
    }

    // Update today's matching daily missions
    const todaysMissions = await tx
      .select()
      .from(dailyMissions)
      .where(
        and(
          eq(dailyMissions.profileId, profile.id),
          eq(dailyMissions.missionDate, todayKey)
        )
      );

    for (const mission of todaysMissions) {
      if (
        doesStudySessionAdvanceMission(mission, {
          subjectName: resolvedSubjectName,
          durationMinutes,
          goalId: resolvedGoalId,
        })
      ) {
        const nextProgress = Math.min(
          mission.targetCount,
          mission.progressCount + 1
        );
        const completed = nextProgress >= mission.targetCount;
        await tx
          .update(dailyMissions)
          .set({
            progressCount: nextProgress,
            status: completed ? "completed" : "active",
            completedAt: completed ? now : null,
          })
          .where(eq(dailyMissions.id, mission.id));
      }
    }

    // Personality evolution from study
    const distinctStudiedBefore = new Set(
      (
        await tx
          .select()
          .from(studySessions)
          .where(eq(studySessions.profileId, profile.id))
      ).map((s) => s.subjectName.toLowerCase())
    );
    const exploredNewSubject = !distinctStudiedBefore.has(
      resolvedSubjectName.toLowerCase()
    );

    const persDelta: Partial<Record<PersonalityDimension, number>> = {
      discipline: durationMinutes >= 20 ? 3 : 2,
      curiosity: exploredNewSubject ? 3 : 1,
      confidence: focusRating >= 4 ? 2 : 1,
    };
    const nextPersonality = applyPersonalityDelta(freshProfile, persDelta);
    const xpRes = applyXpGain(
      freshProfile.level,
      freshProfile.xp,
      pointsEarned
    );

    // Gentle energy spend, wake KIBO automatically if studying
    const nextEnergy = clampScore(
      freshProfile.energy - Math.min(14, Math.ceil(durationMinutes / 5)),
      15,
      100
    );
    const nextHappiness = clampScore(freshProfile.happiness + 6, 0, 100);

    await tx
      .update(companionProfiles)
      .set({
        points: freshProfile.points + pointsEarned,
        totalPointsEarned: freshProfile.totalPointsEarned + pointsEarned,
        level: xpRes.level,
        xp: xpRes.xp,
        energy: nextEnergy,
        happiness: nextHappiness,
        isSleeping: false,
        sleepStartedAt: null,
        currentStreak: nextStreak,
        longestStreak: nextLongest,
        lastStudyDate: todayKey,
        lastInteractionAt: now,
        ...nextPersonality,
        updatedAt: now,
      })
      .where(eq(companionProfiles.id, profile.id));

    await tx.insert(petInteractions).values({
      profileId: profile.id,
      type: "study",
      summary: `Studied ${resolvedSubjectName} for ${durationMinutes}m (+${pointsEarned} pts)`,
      personalityDelta: persDelta,
      pointsDelta: pointsEarned,
    });

    return inserted;
  });

  const achResult = await syncAchievementsAndNotify(profile.id);

  // Re-fetch snapshot and synthesize contextual celebration dialogue
  const baseSnapshot = await getFullCompanionSnapshot({
    trigger: completedGoalTitle
      ? "goal_complete"
      : nextStreak >= 3 && profile.currentStreak !== nextStreak
      ? "streak_milestone"
      : "study_complete",
  });

  const dialogue = generateKiboDialogue({
    profile: baseSnapshot.profile,
    intelligence: baseSnapshot.intelligence,
    trigger: completedGoalTitle
      ? "goal_complete"
      : nextStreak >= 3 && profile.currentStreak !== nextStreak
      ? "streak_milestone"
      : "study_complete",
    subjectName: resolvedSubjectName,
    durationMinutes,
    goalTitle: completedGoalTitle,
    now,
  });

  await db
    .update(companionProfiles)
    .set({ recentDialogueIds: dialogue.nextRecentIds })
    .where(eq(companionProfiles.id, profile.id));

  return {
    snapshot: {
      ...baseSnapshot,
      profile: {
        ...baseSnapshot.profile,
        recentDialogueIds: dialogue.nextRecentIds,
      },
      dialogue,
    },
    session: createdSession,
    pointsEarned: pointsEarned + achResult.pointsAdded,
    newlyUnlockedAchievements: achResult.newlyUnlocked,
  };
}

export async function performPetInteraction(input: {
  action:
    | "pet"
    | "play"
    | "feed_treat"
    | "buy_treat"
    | "sleep"
    | "wake"
    | "water_plant"
    | "toggle_lamp"
    | "buy_decor"
    | "equip_decor"
    | "chat";
  treatId?: string;
  decorId?: string;
  chatTopic?:
    | "chat_next_study"
    | "chat_weekly_review"
    | "chat_encourage"
    | "chat_room";
}): Promise<{
  snapshot: FullCompanionSnapshot;
  newlyUnlockedAchievements: AchievementDefinition[];
}> {
  const profile = await ensureProfileSeeded();
  const now = new Date();
  const todayKey = formatLocalDateKey(now);

  let dialogueTrigger: DialogueTrigger = "greeting";
  let treatName: string | undefined;
  let roomElement: string | undefined;

  await db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profile.id))
      .limit(1);

    const advanceCompanionBondMission = async () => {
      const bondMissions = await tx
        .select()
        .from(dailyMissions)
        .where(
          and(
            eq(dailyMissions.profileId, profile.id),
            eq(dailyMissions.missionDate, todayKey),
            eq(dailyMissions.missionKey, "companion_bond")
          )
        );
      for (const m of bondMissions) {
        if (m.status === "completed") continue;
        const nextP = Math.min(m.targetCount, m.progressCount + 1);
        await tx
          .update(dailyMissions)
          .set({
            progressCount: nextP,
            status: nextP >= m.targetCount ? "completed" : "active",
            completedAt: nextP >= m.targetCount ? now : null,
          })
          .where(eq(dailyMissions.id, m.id));
      }
    };

    switch (input.action) {
      case "pet": {
        const delta = { friendliness: 2 };
        const nextPers = applyPersonalityDelta(fresh, delta);
        await tx
          .update(companionProfiles)
          .set({
            happiness: clampScore(fresh.happiness + 6),
            isSleeping: false,
            sleepStartedAt: null,
            lastInteractionAt: now,
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "pet",
          summary: "Gave KIBO gentle head pats.",
          personalityDelta: delta,
        });
        await advanceCompanionBondMission();
        dialogueTrigger = "pet_interaction";
        break;
      }

      case "play": {
        if (fresh.energy < 10) {
          throw new Error("KIBO is too sleepy to play right now — try resting or feeding a treat first.");
        }
        const delta = { playfulness: 2, friendliness: 1 };
        const nextPers = applyPersonalityDelta(fresh, delta);
        const xpRes = applyXpGain(fresh.level, fresh.xp, 8);
        await tx
          .update(companionProfiles)
          .set({
            energy: clampScore(fresh.energy - 8),
            happiness: clampScore(fresh.happiness + 10),
            level: xpRes.level,
            xp: xpRes.xp,
            isSleeping: false,
            sleepStartedAt: null,
            lastInteractionAt: now,
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "play",
          summary: "Played a lively break activity with KIBO.",
          personalityDelta: delta,
        });
        await advanceCompanionBondMission();
        dialogueTrigger = "play_interaction";
        break;
      }

      case "buy_treat": {
        const treat = TREAT_CATALOG.find((t) => t.id === input.treatId);
        if (!treat) throw new Error("Unknown treat selected.");
        if (fresh.points < treat.cost) {
          throw new Error(
            `Not enough points for ${treat.name} (${treat.cost} pts needed).`
          );
        }
        const inv = { ...(fresh.treatInventory ?? {}) };
        inv[treat.id] = (inv[treat.id] ?? 0) + 1;
        await tx
          .update(companionProfiles)
          .set({
            points: fresh.points - treat.cost,
            treatInventory: inv,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "room",
          summary: `Picked up a ${treat.name} from the pantry.`,
          pointsDelta: -treat.cost,
        });
        treatName = treat.name;
        dialogueTrigger = "greeting";
        break;
      }

      case "feed_treat": {
        const treat = TREAT_CATALOG.find((t) => t.id === input.treatId);
        if (!treat) throw new Error("Unknown treat selected.");
        const inv = { ...(fresh.treatInventory ?? {}) };
        const qty = inv[treat.id] ?? 0;
        if (qty <= 0) {
          throw new Error(`No ${treat.name} left in pantry — buy one with points first!`);
        }
        inv[treat.id] = qty - 1;
        const nextPers = applyPersonalityDelta(fresh, treat.personalityBoost);
        const xpRes = applyXpGain(fresh.level, fresh.xp, 10);
        await tx
          .update(companionProfiles)
          .set({
            treatInventory: inv,
            energy: clampScore(fresh.energy + treat.energyBoost),
            happiness: clampScore(fresh.happiness + treat.happinessBoost),
            level: xpRes.level,
            xp: xpRes.xp,
            isSleeping: false,
            sleepStartedAt: null,
            lastInteractionAt: now,
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "treat",
          summary: `Fed KIBO a ${treat.name}.`,
          personalityDelta: treat.personalityBoost,
        });
        await advanceCompanionBondMission();
        treatName = treat.name;
        dialogueTrigger = "treat_fed";
        break;
      }

      case "sleep": {
        await tx
          .update(companionProfiles)
          .set({
            isSleeping: true,
            sleepStartedAt: now,
            environmentState: {
              ...fresh.environmentState,
              lampOn: false,
            },
            lastInteractionAt: now,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "sleep",
          summary: "Tucked KIBO in for restorative sleep.",
        });
        dialogueTrigger = "sleep";
        break;
      }

      case "wake": {
        const restored = calculateRestoredEnergyDuringSleep(
          fresh.energy,
          fresh.sleepStartedAt,
          now
        );
        // Ensure a deliberate sleep/wake gives a satisfying +12 minimum recharge floor
        const finalEnergy = clampScore(Math.max(restored, fresh.energy + 12));
        const delta = { friendliness: 1 };
        const nextPers = applyPersonalityDelta(fresh, delta);
        await tx
          .update(companionProfiles)
          .set({
            isSleeping: false,
            sleepStartedAt: null,
            energy: finalEnergy,
            happiness: clampScore(fresh.happiness + 5),
            environmentState: {
              ...fresh.environmentState,
              lampOn: true,
            },
            lastInteractionAt: now,
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "wake",
          summary: `Woke KIBO up refreshed (${finalEnergy}% energy).`,
          personalityDelta: delta,
        });
        dialogueTrigger = "wake";
        break;
      }

      case "toggle_lamp": {
        const nextLamp = !fresh.environmentState.lampOn;
        await tx
          .update(companionProfiles)
          .set({
            environmentState: {
              ...fresh.environmentState,
              lampOn: nextLamp,
            },
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        roomElement = nextLamp ? "warm desk lamp (switched on)" : "desk lamp (dimmed)";
        dialogueTrigger = "room_interaction";
        break;
      }

      case "water_plant": {
        const delta = { discipline: 1, friendliness: 1 };
        const nextPers = applyPersonalityDelta(fresh, delta);
        await tx
          .update(companionProfiles)
          .set({
            happiness: clampScore(fresh.happiness + 4),
            environmentState: {
              ...fresh.environmentState,
              plantHydration: 100,
              lastPlantWateredAt: now.toISOString(),
            },
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "room",
          summary: "Watered the sanctuary sprout.",
          personalityDelta: delta,
        });
        roomElement = "desk plant";
        dialogueTrigger = "room_interaction";
        break;
      }

      case "buy_decor": {
        const decor = DECOR_CATALOG.find((d) => d.id === input.decorId);
        if (!decor) throw new Error("Unknown decor item.");
        const unlocked = new Set(fresh.unlockedDecor ?? ["cozy_rug"]);
        if (unlocked.has(decor.id)) {
          throw new Error(`${decor.name} is already unlocked!`);
        }
        if (fresh.points < decor.cost) {
          throw new Error(
            `Not enough points for ${decor.name} (${decor.cost} pts needed).`
          );
        }
        unlocked.add(decor.id);
        const equipped = Array.from(
          new Set([...(fresh.environmentState.equippedDecor ?? []), decor.id])
        );
        await tx
          .update(companionProfiles)
          .set({
            points: fresh.points - decor.cost,
            unlockedDecor: Array.from(unlocked),
            environmentState: {
              ...fresh.environmentState,
              equippedDecor: equipped,
            },
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        await tx.insert(petInteractions).values({
          profileId: fresh.id,
          type: "room",
          summary: `Unlocked and placed "${decor.name}" in KIBO's sanctuary.`,
          pointsDelta: -decor.cost,
        });
        roomElement = decor.name;
        dialogueTrigger = "room_interaction";
        break;
      }

      case "equip_decor": {
        const decor = DECOR_CATALOG.find((d) => d.id === input.decorId);
        if (!decor) throw new Error("Unknown decor item.");
        const unlocked = new Set(fresh.unlockedDecor ?? ["cozy_rug"]);
        if (!unlocked.has(decor.id)) {
          throw new Error("Unlock this item before placing it in the room.");
        }
        const currentEquipped = new Set(
          fresh.environmentState.equippedDecor ?? ["cozy_rug"]
        );
        if (currentEquipped.has(decor.id)) {
          currentEquipped.delete(decor.id);
        } else {
          currentEquipped.add(decor.id);
        }
        await tx
          .update(companionProfiles)
          .set({
            environmentState: {
              ...fresh.environmentState,
              equippedDecor: Array.from(currentEquipped),
            },
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        roomElement = decor.name;
        dialogueTrigger = "room_interaction";
        break;
      }

      case "chat": {
        const delta = { curiosity: 1 };
        const nextPers = applyPersonalityDelta(fresh, delta);
        await tx
          .update(companionProfiles)
          .set({
            lastInteractionAt: now,
            ...nextPers,
            updatedAt: now,
          })
          .where(eq(companionProfiles.id, fresh.id));
        dialogueTrigger = input.chatTopic ?? "greeting";
        break;
      }
    }
  });

  const achResult = await syncAchievementsAndNotify(profile.id);
  const snapshot = await getFullCompanionSnapshot({ trigger: dialogueTrigger });
  const dialogue = generateKiboDialogue({
    profile: snapshot.profile,
    intelligence: snapshot.intelligence,
    trigger: dialogueTrigger,
    treatName,
    roomElement,
    now,
  });

  await db
    .update(companionProfiles)
    .set({ recentDialogueIds: dialogue.nextRecentIds })
    .where(eq(companionProfiles.id, profile.id));

  return {
    snapshot: {
      ...snapshot,
      profile: {
        ...snapshot.profile,
        recentDialogueIds: dialogue.nextRecentIds,
      },
      dialogue,
    },
    newlyUnlockedAchievements: achResult.newlyUnlocked,
  };
}

export async function claimDailyMissionReward(missionId: number): Promise<{
  snapshot: FullCompanionSnapshot;
  pointsAwarded: number;
  newlyUnlockedAchievements: AchievementDefinition[];
}> {
  const profile = await ensureProfileSeeded();
  const now = new Date();
  let missionTitle = "";
  let pointsAwarded = 0;

  await db.transaction(async (tx) => {
    const [mission] = await tx
      .select()
      .from(dailyMissions)
      .where(
        and(
          eq(dailyMissions.id, missionId),
          eq(dailyMissions.profileId, profile.id)
        )
      )
      .limit(1);

    if (!mission) {
      throw new Error("Daily mission not found.");
    }
    if (mission.status !== "completed") {
      throw new Error("Complete this mission before claiming its reward.");
    }
    if (mission.rewardClaimed) {
      throw new Error("Mission reward has already been claimed.");
    }

    const claimKey = `mission:${mission.id}`;
    const insertedClaim = await tx
      .insert(rewardClaims)
      .values({
        profileId: profile.id,
        claimKey,
        source: "mission",
        pointsAwarded: mission.rewardPoints,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedClaim.length === 0) {
      throw new Error("Mission reward has already been claimed.");
    }

    await tx
      .update(dailyMissions)
      .set({
        rewardClaimed: true,
        claimedAt: now,
      })
      .where(eq(dailyMissions.id, mission.id));

    const [fresh] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profile.id))
      .limit(1);

    const delta = { discipline: 2, confidence: 1 };
    const nextPers = applyPersonalityDelta(fresh, delta);
    const xpRes = applyXpGain(fresh.level, fresh.xp, mission.rewardPoints);

    await tx
      .update(companionProfiles)
      .set({
        points: fresh.points + mission.rewardPoints,
        totalPointsEarned: fresh.totalPointsEarned + mission.rewardPoints,
        level: xpRes.level,
        xp: xpRes.xp,
        happiness: clampScore(fresh.happiness + 6),
        ...nextPers,
        updatedAt: now,
      })
      .where(eq(companionProfiles.id, profile.id));

    await tx.insert(petInteractions).values({
      profileId: profile.id,
      type: "milestone",
      summary: `Claimed daily mission "${mission.title}" (+${mission.rewardPoints} pts)`,
      personalityDelta: delta,
      pointsDelta: mission.rewardPoints,
    });

    missionTitle = mission.title;
    pointsAwarded = mission.rewardPoints;
  });

  const achResult = await syncAchievementsAndNotify(profile.id);
  const snapshot = await getFullCompanionSnapshot({ trigger: "mission_complete" });
  const dialogue = generateKiboDialogue({
    profile: snapshot.profile,
    intelligence: snapshot.intelligence,
    trigger: "mission_complete",
    missionTitle,
    now,
  });

  return {
    snapshot: { ...snapshot, dialogue },
    pointsAwarded: pointsAwarded + achResult.pointsAdded,
    newlyUnlockedAchievements: achResult.newlyUnlocked,
  };
}

export async function completeMiniGameRound(input: {
  sessionToken: string;
  gameType: "memory" | "pattern" | "math" | "vocab";
  difficulty: "easy" | "medium" | "hard";
  score: number;
  accuracy: number;
  durationSeconds: number;
}): Promise<{
  snapshot: FullCompanionSnapshot;
  pointsEarned: number;
  newlyUnlockedAchievements: AchievementDefinition[];
}> {
  const profile = await ensureProfileSeeded();
  const now = new Date();
  const todayKey = formatLocalDateKey(now);

  if (!verifySignedGameToken(input.sessionToken, input.gameType, input.difficulty)) {
    throw new Error("Invalid or expired game session token.");
  }

  const boundedAccuracy = clampScore(input.accuracy, 0, 100);
  const boundedScore = Math.max(0, Math.min(2000, Math.round(input.score)));
  const boundedDuration = Math.max(1, Math.min(3600, Math.round(input.durationSeconds)));

  const diffMultiplier =
    input.difficulty === "hard" ? 1.5 : input.difficulty === "medium" ? 1.25 : 1;
  const baseReward = Math.max(
    8,
    Math.min(
      55,
      Math.round((12 + (boundedAccuracy / 100) * 18) * diffMultiplier)
    )
  );

  const gameNames: Record<string, string> = {
    memory: "Memory Glyph Match",
    pattern: "Sequence & Pattern Lab",
    math: "Quick Math Sprint",
    vocab: "Lexicon Word Weaver",
  };

  await db.transaction(async (tx) => {
    const claimKey = `game:${input.sessionToken}`;
    const insertedClaim = await tx
      .insert(rewardClaims)
      .values({
        profileId: profile.id,
        claimKey,
        source: "game",
        pointsAwarded: baseReward,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedClaim.length === 0) {
      throw new Error("This game round's reward has already been claimed.");
    }

    await tx.insert(gameRecords).values({
      profileId: profile.id,
      gameType: input.gameType,
      difficulty: input.difficulty,
      score: boundedScore,
      accuracy: boundedAccuracy,
      durationSeconds: boundedDuration,
      pointsEarned: baseReward,
      sessionToken: input.sessionToken,
    });

    // Advance cognitive_play daily mission if present
    const cogMissions = await tx
      .select()
      .from(dailyMissions)
      .where(
        and(
          eq(dailyMissions.profileId, profile.id),
          eq(dailyMissions.missionDate, todayKey),
          eq(dailyMissions.missionKey, "cognitive_play")
        )
      );

    for (const m of cogMissions) {
      if (m.status === "completed") continue;
      const nextP = Math.min(m.targetCount, m.progressCount + 1);
      await tx
        .update(dailyMissions)
        .set({
          progressCount: nextP,
          status: nextP >= m.targetCount ? "completed" : "active",
          completedAt: nextP >= m.targetCount ? now : null,
        })
        .where(eq(dailyMissions.id, m.id));
    }

    const [fresh] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profile.id))
      .limit(1);

    const persDelta: Partial<Record<PersonalityDimension, number>> = {
      playfulness: 2,
      curiosity: input.gameType === "pattern" || input.gameType === "vocab" ? 2 : 1,
      confidence: input.difficulty === "hard" || boundedAccuracy >= 85 ? 2 : 1,
    };
    const nextPers = applyPersonalityDelta(fresh, persDelta);
    const xpRes = applyXpGain(fresh.level, fresh.xp, baseReward);

    await tx
      .update(companionProfiles)
      .set({
        points: fresh.points + baseReward,
        totalPointsEarned: fresh.totalPointsEarned + baseReward,
        level: xpRes.level,
        xp: xpRes.xp,
        happiness: clampScore(fresh.happiness + 8),
        energy: clampScore(fresh.energy - 4, 15, 100),
        isSleeping: false,
        sleepStartedAt: null,
        lastInteractionAt: now,
        ...nextPers,
        updatedAt: now,
      })
      .where(eq(companionProfiles.id, profile.id));

    await tx.insert(petInteractions).values({
      profileId: profile.id,
      type: "game",
      summary: `Completed ${gameNames[input.gameType]} (${input.difficulty}) — Score ${boundedScore} (+${baseReward} pts)`,
      personalityDelta: persDelta,
      pointsDelta: baseReward,
    });
  });

  const achResult = await syncAchievementsAndNotify(profile.id);
  const snapshot = await getFullCompanionSnapshot({ trigger: "game_complete" });
  const dialogue = generateKiboDialogue({
    profile: snapshot.profile,
    intelligence: snapshot.intelligence,
    trigger: "game_complete",
    gameName: gameNames[input.gameType],
    gameScore: boundedScore,
    now,
  });

  return {
    snapshot: { ...snapshot, dialogue },
    pointsEarned: baseReward + achResult.pointsAdded,
    newlyUnlockedAchievements: achResult.newlyUnlocked,
  };
}

export async function claimGoalCompletionBonus(goalId: number): Promise<{
  snapshot: FullCompanionSnapshot;
  pointsAwarded: number;
  newlyUnlockedAchievements: AchievementDefinition[];
}> {
  const profile = await ensureProfileSeeded();
  const bonus = 50;
  let goalTitle = "";

  await db.transaction(async (tx) => {
    const [goal] = await tx
      .select()
      .from(learningGoals)
      .where(
        and(
          eq(learningGoals.id, goalId),
          eq(learningGoals.profileId, profile.id)
        )
      )
      .limit(1);

    if (!goal) throw new Error("Learning goal not found.");
    if (goal.status !== "completed") {
      throw new Error("Complete this goal before claiming its completion bonus.");
    }
    if (goal.rewardClaimed) {
      throw new Error("Goal completion bonus already claimed.");
    }

    const insertedClaim = await tx
      .insert(rewardClaims)
      .values({
        profileId: profile.id,
        claimKey: `goal:${goal.id}`,
        source: "goal",
        pointsAwarded: bonus,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedClaim.length === 0) {
      throw new Error("Goal completion bonus already claimed.");
    }

    await tx
      .update(learningGoals)
      .set({ rewardClaimed: true })
      .where(eq(learningGoals.id, goal.id));

    const [fresh] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profile.id))
      .limit(1);

    const xpRes = applyXpGain(fresh.level, fresh.xp, bonus);
    await tx
      .update(companionProfiles)
      .set({
        points: fresh.points + bonus,
        totalPointsEarned: fresh.totalPointsEarned + bonus,
        level: xpRes.level,
        xp: xpRes.xp,
        updatedAt: new Date(),
      })
      .where(eq(companionProfiles.id, profile.id));

    goalTitle = goal.title;
  });

  const achResult = await syncAchievementsAndNotify(profile.id);
  const snapshot = await getFullCompanionSnapshot({ trigger: "goal_complete" });
  const dialogue = generateKiboDialogue({
    profile: snapshot.profile,
    intelligence: snapshot.intelligence,
    trigger: "goal_complete",
    goalTitle,
  });

  return {
    snapshot: { ...snapshot, dialogue },
    pointsAwarded: bonus + achResult.pointsAdded,
    newlyUnlockedAchievements: achResult.newlyUnlocked,
  };
}
