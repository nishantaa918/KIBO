/**
 * KIBO 2.0 server orchestration: learning memory, spaced revision,
 * boss battles, and the living world. All writes are transactional, and
 * rewards are guarded by unique reward-claim keys.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  bossBattles,
  companionProfiles,
  dailyMissions,
  DEFAULT_WORLD_STATE,
  learningGoals,
  petInteractions,
  rewardClaims,
  studySessions,
  subjects,
  topicReviews,
  topics,
  type BattleAnswerRecord,
  type BattleQuestionRecord,
  type BossBattle,
  type Topic,
  type WorldState,
} from "@/db/schema";
import { ACHIEVEMENT_CATALOG, formatLocalDateKey } from "../kibo/constants";
import { computeLearningIntelligence } from "../kibo/learning-intelligence";
import {
  applyPersonalityDelta,
  applyXpGain,
  clampScore,
} from "../kibo/personality";
import {
  ensureProfileSeeded,
  getFullCompanionSnapshot,
  syncAchievementsAndNotify,
  type FullCompanionSnapshot,
} from "../kibo/server-service";
import {
  bankForSubject,
  bossNameFor,
  simplerExplanationFor,
} from "./question-bank";
import {
  accuracyPct,
  buildReviewQueue,
  chooseBattleDifficulty,
  computeKiboStatus,
  computeMilestones,
  computeReview,
  computeSubjectProgress,
  daysOverdue,
  effectiveMastery,
  generateRecommendations,
  isDueAt,
  needsSimplerExplanation,
  selectBattleQuestions,
  type BattleKind,
  type BattleSummaryLite,
  type ReviewOutcome,
  type ReviewableTopic,
} from "./study-brain";
import {
  ACCESSORIES,
  LOCATIONS,
  SCARF_COLORS,
  computeWorldUnlocks,
} from "./world";
import type {
  BattleResultView,
  BattleReviewItem,
  BattleSummaryView,
  BattleView,
  BrainSnapshot,
  TopicView,
  WorldView,
} from "./types";
import { HttpError } from "./validation";

const BOSS_MAX_HP = 100;
const PLAYER_MAX_HP = 100;
const QUESTIONS_PER_BATTLE = 5;
const WIN_ACCURACY = 0.6;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function topicUpdateFromReview(
  r: {
    mastery: number;
    easeFactor: number;
    intervalDays: number;
    repetitions: number;
    lapses: number;
    status: string;
    nextReviewAt: Date;
    lastReviewedAt: Date;
  },
  now: Date
) {
  return {
    mastery: r.mastery,
    easeFactor: r.easeFactor,
    intervalDays: r.intervalDays,
    repetitions: r.repetitions,
    lapses: r.lapses,
    status: r.status,
    nextReviewAt: r.nextReviewAt,
    lastReviewedAt: r.lastReviewedAt,
    updatedAt: now,
  };
}

/** Marks today's mission with the given key as progressed (idempotent per action). */
async function advanceMission(profileId: number, missionKey: string, now: Date) {
  const todayKey = formatLocalDateKey(now);
  const rows = await db
    .select()
    .from(dailyMissions)
    .where(
      and(
        eq(dailyMissions.profileId, profileId),
        eq(dailyMissions.missionDate, todayKey),
        eq(dailyMissions.missionKey, missionKey)
      )
    );
  for (const m of rows) {
    if (m.status === "completed") continue;
    const next = Math.min(m.targetCount, m.progressCount + 1);
    const done = next >= m.targetCount;
    await db
      .update(dailyMissions)
      .set({
        progressCount: next,
        status: done ? "completed" : "active",
        completedAt: done ? now : null,
      })
      .where(eq(dailyMissions.id, m.id));
  }
}

/** Keeps the world's unlocked locations and accessories in step with real achievements. */
async function reconcileWorld(profileId: number): Promise<WorldState> {
  const [me] = await db
    .select()
    .from(companionProfiles)
    .where(eq(companionProfiles.id, profileId))
    .limit(1);
  const achRows = await db
    .select({ code: achievements.code })
    .from(achievements)
    .where(eq(achievements.profileId, profileId));

  const current: WorldState = me.worldState ?? DEFAULT_WORLD_STATE;
  const unlocks = computeWorldUnlocks({
    achievementCodes: new Set(achRows.map((a) => a.code)),
    level: me.level,
  });
  const locations = Array.from(new Set([...current.locations, ...unlocks.locations]));
  const accessories = Array.from(new Set([...current.accessories, ...unlocks.accessories]));

  if (
    locations.length === current.locations.length &&
    accessories.length === current.accessories.length
  ) {
    return current;
  }
  const next: WorldState = { ...current, locations, accessories };
  await db
    .update(companionProfiles)
    .set({ worldState: next, updatedAt: new Date() })
    .where(eq(companionProfiles.id, profileId));
  return next;
}

function toTopicView(t: Topic, now: Date): TopicView {
  const needsSimpler = needsSimplerExplanation(t);
  return {
    id: t.id,
    subjectName: t.subjectName,
    name: t.name,
    mastery: t.mastery,
    effectiveMastery: effectiveMastery(t.mastery, t.selfRating),
    selfRating: t.selfRating,
    status: t.status as TopicView["status"],
    repetitions: t.repetitions,
    lapses: t.lapses,
    intervalDays: t.intervalDays,
    nextReviewAt: t.nextReviewAt ? t.nextReviewAt.toISOString() : null,
    lastReviewedAt: t.lastReviewedAt ? t.lastReviewedAt.toISOString() : null,
    studyMinutes: t.studyMinutes,
    overdueDays: daysOverdue(t.nextReviewAt, now),
    isDue: isDueAt(t.nextReviewAt, now),
    needsSimpler,
    simplerExplanation: needsSimpler ? simplerExplanationFor(t.subjectName, t.name) : null,
  };
}

function toBattleSummary(b: BossBattle): BattleSummaryView {
  return {
    id: b.id,
    kind: b.kind as BattleKind,
    subjectName: b.subjectName,
    bossName: b.bossName,
    difficulty: b.difficulty,
    status: b.status as BattleSummaryView["status"],
    correctCount: b.correctCount,
    totalQuestions: b.totalQuestions,
    xpAwarded: b.xpAwarded,
    pointsAwarded: b.pointsAwarded,
    startedAt: b.startedAt.toISOString(),
    completedAt: b.completedAt ? b.completedAt.toISOString() : null,
  };
}

/** Converts a stored battle to a client view. The answer key is never exposed while active. */
function toBattleView(b: BossBattle): BattleView {
  const active = b.status === "active";
  const q: BattleQuestionRecord | undefined = active ? b.questions[b.currentIndex] : undefined;
  const review: BattleReviewItem[] = active
    ? []
    : b.answers.map((a: BattleAnswerRecord) => {
        const item = b.questions[a.questionIndex];
        return {
          questionIndex: a.questionIndex,
          prompt: item?.prompt ?? "",
          topic: item?.topic ?? "",
          chosen: item ? item.options[a.choice] ?? null : null,
          correct: a.correct,
          correctAnswer: item ? item.options[item.answerIndex] ?? "" : "",
          explanation: item?.explanation ?? "",
          usedSimpler: a.usedSimpler,
        };
      });

  return {
    ...toBattleSummary(b),
    bossHp: b.bossHp,
    bossMaxHp: b.bossMaxHp,
    playerHp: b.playerHp,
    playerMaxHp: PLAYER_MAX_HP,
    currentIndex: b.currentIndex,
    currentAttempts: b.currentAttempts,
    currentQuestion: q
      ? {
          index: b.currentIndex,
          prompt: q.prompt,
          options: q.options,
          topic: q.topic,
          difficulty: q.difficulty,
        }
      : null,
    review,
  };
}

function buildWorldView(state: WorldState): WorldView {
  return {
    currentLocation: state.currentLocation,
    equippedAccessory: state.equippedAccessory,
    scarfColor: state.scarfColor,
    scarfColors: [...SCARF_COLORS],
    locations: LOCATIONS.map((loc) => ({
      id: loc.id,
      name: loc.name,
      description: loc.description,
      unlocked: state.locations.includes(loc.id),
      unlockHint: loc.unlockHint,
      wall: loc.wall,
      floor: loc.floor,
      accent: loc.accent,
    })),
    accessories: ACCESSORIES.map((acc) => {
      const achievement = ACHIEVEMENT_CATALOG.find((a) => a.code === acc.achievementCode);
      return {
        id: acc.id,
        name: acc.name,
        description: acc.description,
        unlocked: state.accessories.includes(acc.id),
        unlockHint: achievement
          ? `Earn the "${achievement.title}" achievement`
          : "Keep studying to unlock",
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export async function getBrainSnapshot(): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  const world = await reconcileWorld(profile.id);
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const [me] = await db
    .select()
    .from(companionProfiles)
    .where(eq(companionProfiles.id, profile.id))
    .limit(1);

  const [subjectRows, topicRows, battleRows, historyRows, sessionRows, goalRows, reviewCountRows] =
    await Promise.all([
      db.select().from(subjects).where(eq(subjects.profileId, profile.id)).orderBy(subjects.id),
      db
        .select()
        .from(topics)
        .where(eq(topics.profileId, profile.id))
        .orderBy(topics.subjectName, topics.name),
      db
        .select()
        .from(bossBattles)
        .where(eq(bossBattles.profileId, profile.id))
        .orderBy(desc(bossBattles.startedAt))
        .limit(200),
      db
        .select()
        .from(topicReviews)
        .where(eq(topicReviews.profileId, profile.id))
        .orderBy(desc(topicReviews.reviewedAt))
        .limit(12),
      db
        .select()
        .from(studySessions)
        .where(eq(studySessions.profileId, profile.id))
        .orderBy(desc(studySessions.completedAt)),
      db.select().from(learningGoals).where(eq(learningGoals.profileId, profile.id)),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(topicReviews)
        .where(eq(topicReviews.profileId, profile.id)),
    ]);

  const activeSubjects = subjectRows.filter((s) => s.isActive);
  const reviewable: ReviewableTopic[] = topicRows.map((t) => ({
    id: t.id,
    name: t.name,
    subjectName: t.subjectName,
    mastery: t.mastery,
    selfRating: t.selfRating,
    status: t.status,
    easeFactor: t.easeFactor,
    intervalDays: t.intervalDays,
    repetitions: t.repetitions,
    lapses: t.lapses,
    nextReviewAt: t.nextReviewAt,
    lastReviewedAt: t.lastReviewedAt,
  }));

  const queue = buildReviewQueue(reviewable, now);
  const battleSummaries: BattleSummaryLite[] = battleRows.map((b) => ({
    subjectName: b.subjectName,
    status: b.status,
    correctCount: b.correctCount,
    totalQuestions: b.totalQuestions,
    difficulty: b.difficulty,
    completedAt: b.completedAt,
  }));
  const subjectProgress = computeSubjectProgress(
    activeSubjects.map((s) => ({ name: s.name, color: s.color })),
    reviewable,
    battleSummaries,
    now
  );

  const intelligence = computeLearningIntelligence({
    sessions: sessionRows,
    subjects: subjectRows,
    goals: goalRows,
    preferredDuration: me.studyPreferences.preferredDuration,
    now,
  });

  const todayMinutes = sessionRows
    .filter((s) => new Date(s.completedAt) >= startOfDay)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const battleable = activeSubjects
    .filter((s) => bankForSubject(s.name).length >= 3)
    .map((s) => s.name);
  const overdueCount = queue.filter((q) => q.overdueDays > 0).length;
  const lastBattle = battleRows.find((b) => b.status !== "active");
  const reviewsDone = reviewCountRows[0]?.c ?? 0;
  const masteredCount = topicRows.filter((t) => t.status === "mastered").length;
  const bossWins = battleRows.filter((b) => b.status === "won").length;

  const recommendations = generateRecommendations({
    now,
    queue,
    topics: reviewable,
    subjectProgress,
    battleableSubjects: battleable,
    neglected: intelligence.neglectedSubjects.map((n) => ({
      subjectName: n.subjectName,
      reason: n.reason,
    })),
    todayMinutes,
  });

  const milestones = computeMilestones({
    totalSessions: sessionRows.length,
    masteredTopics: masteredCount,
    reviewsDone,
    bossWins,
    longestStreak: me.longestStreak,
    subjectsStudied: new Set(sessionRows.map((s) => s.subjectName.toLowerCase())).size,
    accessoriesOwned: world.accessories.length,
  });

  const kiboStatus = computeKiboStatus({
    isSleeping: me.isSleeping,
    energy: me.energy,
    overdueCount,
    todayMinutes,
    lastBattleOutcome: lastBattle
      ? lastBattle.status === "won"
        ? "won"
        : "lost"
      : null,
  });

  const topicNameById = new Map(topicRows.map((t) => [t.id, t]));

  return {
    generatedAt: now.toISOString(),
    topics: topicRows.map((t) => toTopicView(t, now)),
    reviewQueue: queue.map((q) => ({ ...q })),
    dueCount: queue.length,
    overdueCount,
    subjectProgress: subjectProgress.map((s) => ({
      ...s,
      lastStudied: s.lastStudied ? s.lastStudied.toISOString() : null,
    })),
    recommendations,
    milestones,
    battles: battleRows.slice(0, 20).map(toBattleSummary),
    battleableSubjects: battleable,
    reviewHistory: historyRows.map((r) => {
      const topic = topicNameById.get(r.topicId);
      return {
        id: r.id,
        topicName: topic?.name ?? "Deleted topic",
        subjectName: topic?.subjectName ?? "",
        outcome: r.outcome,
        source: r.source,
        reviewedAt: r.reviewedAt.toISOString(),
        masteryDelta: r.newMastery - r.previousMastery,
      };
    }),
    kiboStatus,
    todayMinutes,
    suggestBreak: todayMinutes >= 45,
    world: buildWorldView(world),
  };
}

// ---------------------------------------------------------------------------
// Topics & spaced revision
// ---------------------------------------------------------------------------

export async function createTopic(input: { subjectName: string; name: string }): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  const subjectKey = input.subjectName.trim().toLowerCase();
  const subjectRows = await db
    .select()
    .from(subjects)
    .where(and(eq(subjects.profileId, profile.id), eq(subjects.isActive, true)));
  const subject = subjectRows.find((s) => s.name.toLowerCase() === subjectKey);
  if (!subject) {
    throw new HttpError(400, "Choose one of your active subjects first.");
  }

  const existing = await db
    .select({ id: topics.id })
    .from(topics)
    .where(
      and(
        eq(topics.profileId, profile.id),
        eq(topics.subjectName, subject.name),
        eq(topics.name, input.name)
      )
    )
    .limit(1);
  if (existing.length > 0) {
    throw new HttpError(409, "That topic is already in your learning memory.");
  }

  await db.insert(topics).values({
    profileId: profile.id,
    subjectName: subject.name,
    name: input.name,
    status: "new",
  });
  return getBrainSnapshot();
}

async function findOwnedTopic(profileId: number, topicId: number): Promise<Topic> {
  const [row] = await db
    .select()
    .from(topics)
    .where(and(eq(topics.id, topicId), eq(topics.profileId, profileId)))
    .limit(1);
  if (!row) throw new HttpError(404, "Topic not found.");
  return row;
}

export async function setTopicSelfRating(topicId: number, rating: number): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  await findOwnedTopic(profile.id, topicId);
  await db
    .update(topics)
    .set({ selfRating: rating, updatedAt: new Date() })
    .where(and(eq(topics.id, topicId), eq(topics.profileId, profile.id)));
  return getBrainSnapshot();
}

export async function deleteTopic(topicId: number): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  await findOwnedTopic(profile.id, topicId);
  await db
    .delete(topics)
    .where(and(eq(topics.id, topicId), eq(topics.profileId, profile.id)));
  return getBrainSnapshot();
}

/** Called after each study session: creates/updates the topic and schedules its first revision. */
export async function registerStudyTopic(input: {
  subjectName: string;
  topic: string;
  durationMinutes: number;
  focusRating: number;
}): Promise<void> {
  const name = input.topic.trim().slice(0, 120);
  if (!name) return;
  const profile = await ensureProfileSeeded();
  const now = new Date();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(topics)
      .where(
        and(
          eq(topics.profileId, profile.id),
          eq(topics.subjectName, input.subjectName),
          eq(topics.name, name)
        )
      )
      .for("update");

    let row: Topic;
    if (existing) {
      row = existing;
    } else {
      const [created] = await tx
        .insert(topics)
        .values({ profileId: profile.id, subjectName: input.subjectName, name, status: "learning" })
        .returning();
      row = created;
    }

    const outcome: ReviewOutcome = input.focusRating >= 4 ? "good" : "hard";
    const r = computeReview(row, outcome, now, daysOverdue(row.nextReviewAt, now));
    await tx
      .update(topics)
      .set({
        ...topicUpdateFromReview(r, now),
        studyMinutes: row.studyMinutes + input.durationMinutes,
      })
      .where(eq(topics.id, row.id));
    await tx.insert(topicReviews).values({
      profileId: profile.id,
      topicId: row.id,
      outcome,
      source: "study",
      previousMastery: row.mastery,
      newMastery: r.mastery,
      intervalDays: r.intervalDays,
      wasOverdue: isDueAt(row.nextReviewAt, now),
      reviewedAt: now,
    });
  });
}

export async function reviewTopic(topicId: number, outcome: ReviewOutcome): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  const now = new Date();

  const wasDue = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(topics)
      .where(and(eq(topics.id, topicId), eq(topics.profileId, profile.id)))
      .for("update");
    if (!row) throw new HttpError(404, "Topic not found.");

    const due = isDueAt(row.nextReviewAt, now);
    const overdueDays = daysOverdue(row.nextReviewAt, now);
    const r = computeReview(row, outcome, now, overdueDays);

    await tx.update(topics).set(topicUpdateFromReview(r, now)).where(eq(topics.id, row.id));
    await tx.insert(topicReviews).values({
      profileId: profile.id,
      topicId: row.id,
      outcome,
      source: "revision",
      previousMastery: row.mastery,
      newMastery: r.mastery,
      intervalDays: r.intervalDays,
      wasOverdue: due,
      reviewedAt: now,
    });
    return due;
  });

  if (wasDue) await advanceMission(profile.id, "revise_overdue", now);
  await syncAchievementsAndNotify(profile.id);
  return getBrainSnapshot();
}

// ---------------------------------------------------------------------------
// Boss battles
// ---------------------------------------------------------------------------

export async function startBattle(input: {
  subjectName: string;
  kind: BattleKind;
}): Promise<{ battle: BattleView; brain: BrainSnapshot }> {
  const profile = await ensureProfileSeeded();
  const now = new Date();

  // One open battle at a time: resume it instead of orphaning it.
  const [openBattle] = await db
    .select()
    .from(bossBattles)
    .where(and(eq(bossBattles.profileId, profile.id), eq(bossBattles.status, "active")))
    .orderBy(desc(bossBattles.startedAt))
    .limit(1);
  if (openBattle) {
    return { battle: toBattleView(openBattle), brain: await getBrainSnapshot() };
  }

  const subjectRows = await db
    .select()
    .from(subjects)
    .where(and(eq(subjects.profileId, profile.id), eq(subjects.isActive, true)));
  const subject = subjectRows.find(
    (s) => s.name.toLowerCase() === input.subjectName.trim().toLowerCase()
  );
  if (!subject) throw new HttpError(404, "Subject not found.");

  const pool = bankForSubject(subject.name);
  if (pool.length < 3) {
    throw new HttpError(
      400,
      "Boss battles are not available for this subject yet. Mathematics, Computer Science, Literature and Biology have battle banks."
    );
  }

  const subjectTopics = await db
    .select()
    .from(topics)
    .where(and(eq(topics.profileId, profile.id), eq(topics.subjectName, subject.name)));
  const dueTopics = new Set(
    subjectTopics.filter((t) => isDueAt(t.nextReviewAt, now)).map((t) => t.name.toLowerCase())
  );
  if (input.kind === "revision_drill" && dueTopics.size === 0) {
    throw new HttpError(400, "No topics in this subject are due for revision right now.");
  }

  const recent = await db
    .select()
    .from(bossBattles)
    .where(
      and(eq(bossBattles.profileId, profile.id), eq(bossBattles.subjectName, subject.name))
    )
    .orderBy(desc(bossBattles.startedAt))
    .limit(3);
  const recentAccuracies = recent
    .filter((b) => b.status !== "active")
    .map((b) => accuracyPct(b.correctCount, b.totalQuestions));
  const averageMastery = subjectTopics.length
    ? Math.round(
        subjectTopics.reduce((sum, t) => sum + effectiveMastery(t.mastery, t.selfRating), 0) /
          subjectTopics.length
      )
    : 0;
  const difficulty = chooseBattleDifficulty(recentAccuracies, averageMastery);

  const picked = selectBattleQuestions({
    pool,
    targetDifficulty: difficulty,
    dueTopics,
    kind: input.kind,
    count: QUESTIONS_PER_BATTLE,
  });
  const questions: BattleQuestionRecord[] = picked.map((q) => ({
    bankId: q.id,
    topic: q.topic,
    difficulty: q.difficulty,
    prompt: q.prompt,
    options: q.options,
    answerIndex: q.answerIndex,
    hint: q.hint,
    explanation: q.explanation,
    simpler: q.simpler,
  }));

  const [row] = await db
    .insert(bossBattles)
    .values({
      profileId: profile.id,
      kind: input.kind,
      subjectName: subject.name,
      bossName: bossNameFor(subject.name),
      difficulty,
      questions,
      totalQuestions: questions.length,
      bossHp: BOSS_MAX_HP,
      bossMaxHp: BOSS_MAX_HP,
      playerHp: PLAYER_MAX_HP,
    })
    .returning();

  return { battle: toBattleView(row), brain: await getBrainSnapshot() };
}

export async function getBattleView(battleId: number): Promise<BattleView> {
  const profile = await ensureProfileSeeded();
  const [row] = await db
    .select()
    .from(bossBattles)
    .where(and(eq(bossBattles.id, battleId), eq(bossBattles.profileId, profile.id)))
    .limit(1);
  if (!row) throw new HttpError(404, "Battle not found.");
  return toBattleView(row);
}

/** Non-scoring hint-style explanation for the current question. */
export async function getSimplerExplanation(battleId: number): Promise<{
  simpler: string;
  hint: string;
}> {
  const profile = await ensureProfileSeeded();
  const [row] = await db
    .select()
    .from(bossBattles)
    .where(and(eq(bossBattles.id, battleId), eq(bossBattles.profileId, profile.id)))
    .limit(1);
  if (!row) throw new HttpError(404, "Battle not found.");
  if (row.status !== "active") throw new HttpError(409, "This battle has already ended.");
  const q = row.questions[row.currentIndex];
  if (!q) throw new HttpError(409, "No question is pending.");
  return { simpler: q.simpler, hint: q.hint };
}

export interface BattleAnswerOutcome {
  battle: BattleView;
  result: BattleResultView;
  snapshot?: FullCompanionSnapshot;
  brain?: BrainSnapshot;
}

export async function answerBattle(
  battleId: number,
  input: { choice: number; usedSimpler: boolean }
): Promise<BattleAnswerOutcome> {
  const profile = await ensureProfileSeeded();
  const now = new Date();

  const outcome = await db.transaction(async (tx) => {
    // Row lock prevents double submission racing the same question.
    const [b] = await tx
      .select()
      .from(bossBattles)
      .where(and(eq(bossBattles.id, battleId), eq(bossBattles.profileId, profile.id)))
      .for("update");
    if (!b) throw new HttpError(404, "Battle not found.");
    if (b.status !== "active") throw new HttpError(409, "This battle has already ended.");

    const q = b.questions[b.currentIndex];
    if (!q) throw new HttpError(409, "No question is pending.");
    if (input.choice < 0 || input.choice >= q.options.length) {
      throw new HttpError(400, "Choice is out of range.");
    }

    const attempts = b.currentAttempts + 1;
    const correct = input.choice === q.answerIndex;
    const damagePerCorrect = Math.ceil(b.bossMaxHp / b.totalQuestions);
    const playerDamage = 12 + b.difficulty * 3;

    let bossHp = b.bossHp;
    let playerHp = b.playerHp;
    let correctCount = b.correctCount;
    let advanced = false;
    let revealed = false;
    const answers: BattleAnswerRecord[] = [...b.answers];

    if (correct) {
      bossHp = Math.max(0, bossHp - damagePerCorrect);
      correctCount += 1;
      advanced = true;
    } else {
      playerHp = Math.max(0, playerHp - playerDamage);
      // Two misses reveal the answer so students are never stuck.
      if (attempts >= 2 || playerHp <= 0) {
        advanced = true;
        revealed = true;
      }
    }

    if (advanced) {
      answers.push({
        questionIndex: b.currentIndex,
        choice: input.choice,
        correct,
        attempts,
        usedSimpler: input.usedSimpler,
      });
    }

    const nextIndex = advanced ? b.currentIndex + 1 : b.currentIndex;
    const finished = advanced && (playerHp <= 0 || nextIndex >= b.totalQuestions);
    const won =
      finished && playerHp > 0 && correctCount / b.totalQuestions >= WIN_ACCURACY;

    await tx
      .update(bossBattles)
      .set({
        bossHp,
        playerHp,
        correctCount,
        answers,
        currentIndex: nextIndex,
        currentAttempts: advanced ? 0 : attempts,
        status: finished ? (won ? "won" : "lost") : "active",
        completedAt: finished ? now : null,
      })
      .where(eq(bossBattles.id, battleId));

    return { correct, advanced, revealed, finished, won, q, subjectName: b.subjectName };
  });

  const result: BattleResultView = {
    correct: outcome.correct,
    advanced: outcome.advanced,
    revealed: outcome.revealed,
    hint: !outcome.correct && !outcome.advanced ? outcome.q.hint : null,
    explanation: outcome.advanced ? outcome.q.explanation : null,
    simpler: outcome.advanced ? outcome.q.simpler : null,
    correctAnswer: outcome.advanced ? outcome.q.options[outcome.q.answerIndex] ?? null : null,
  };

  if (outcome.finished) {
    await finalizeBattle(profile.id, battleId, outcome.won, now);
    const [fresh] = await db
      .select()
      .from(bossBattles)
      .where(eq(bossBattles.id, battleId))
      .limit(1);
    const snapshot = await getFullCompanionSnapshot({
      trigger: outcome.won ? "boss_win" : "boss_loss",
    });
    const brain = await getBrainSnapshot();
    return { battle: toBattleView(fresh), result, snapshot, brain };
  }

  const [fresh] = await db
    .select()
    .from(bossBattles)
    .where(eq(bossBattles.id, battleId))
    .limit(1);
  return { battle: toBattleView(fresh), result };
}

/**
 * Applies rewards and learning updates exactly once per battle.
 * The unique reward claim key `battle:<id>` makes repeated calls no-ops.
 */
async function finalizeBattle(profileId: number, battleId: number, won: boolean, now: Date) {
  await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(bossBattles)
      .where(eq(bossBattles.id, battleId))
      .for("update");
    if (!b || b.status === "active") return;

    const claim = await tx
      .insert(rewardClaims)
      .values({
        profileId,
        claimKey: `battle:${b.id}`,
        source: "battle",
        pointsAwarded: 0,
      })
      .onConflictDoNothing()
      .returning({ id: rewardClaims.id });
    if (claim.length === 0) return;

    const perfect = b.correctCount === b.totalQuestions;
    const xp = 30 + 10 * b.difficulty + 6 * b.correctCount + (won ? 40 : 0) + (perfect ? 25 : 0);
    const points = Math.round(xp / 2);

    await tx
      .update(rewardClaims)
      .set({ pointsAwarded: points })
      .where(eq(rewardClaims.claimKey, `battle:${b.id}`));

    const [me] = await tx
      .select()
      .from(companionProfiles)
      .where(eq(companionProfiles.id, profileId))
      .for("update");
    const xpRes = applyXpGain(me.level, me.xp, xp);
    const delta = { confidence: won ? 3 : 1, discipline: 2 };
    const pers = applyPersonalityDelta(me, delta);

    await tx
      .update(companionProfiles)
      .set({
        points: me.points + points,
        totalPointsEarned: me.totalPointsEarned + points,
        level: xpRes.level,
        xp: xpRes.xp,
        happiness: clampScore(me.happiness + (won ? 8 : 3)),
        lastInteractionAt: now,
        ...pers,
        updatedAt: now,
      })
      .where(eq(companionProfiles.id, profileId));

    await tx
      .update(bossBattles)
      .set({ xpAwarded: xp, pointsAwarded: points })
      .where(eq(bossBattles.id, b.id));

    await tx.insert(petInteractions).values({
      profileId,
      type: "battle",
      summary: `${won ? "Defeated" : "Challenged"} ${b.bossName} (${b.correctCount}/${b.totalQuestions}) +${xp} XP`,
      personalityDelta: delta,
      pointsDelta: points,
    });

    // Learning evidence: each answered question updates its matching topic's memory.
    const subjectTopics = await tx
      .select()
      .from(topics)
      .where(and(eq(topics.profileId, profileId), eq(topics.subjectName, b.subjectName)));
    const latest = new Map(subjectTopics.map((t) => [t.name.toLowerCase(), t]));

    for (const ans of b.answers) {
      const q = b.questions[ans.questionIndex];
      if (!q) continue;
      const key = q.topic.toLowerCase();
      const current = latest.get(key);
      if (!current) continue;

      const outcome: ReviewOutcome = ans.correct ? "good" : "again";
      const r = computeReview(current, outcome, now, daysOverdue(current.nextReviewAt, now));
      await tx.update(topics).set(topicUpdateFromReview(r, now)).where(eq(topics.id, current.id));
      await tx.insert(topicReviews).values({
        profileId,
        topicId: current.id,
        outcome,
        source: "battle",
        previousMastery: current.mastery,
        newMastery: r.mastery,
        intervalDays: r.intervalDays,
        wasOverdue: isDueAt(current.nextReviewAt, now),
        reviewedAt: now,
      });
      latest.set(key, {
        ...current,
        mastery: r.mastery,
        easeFactor: r.easeFactor,
        intervalDays: r.intervalDays,
        repetitions: r.repetitions,
        lapses: r.lapses,
        status: r.status,
        nextReviewAt: r.nextReviewAt,
        lastReviewedAt: now,
      });
    }
  });

  if (won) await advanceMission(profileId, "boss_challenge", now);
  await syncAchievementsAndNotify(profileId);
}

// ---------------------------------------------------------------------------
// Living world
// ---------------------------------------------------------------------------

export async function updateWorld(input: {
  currentLocation?: string;
  equippedAccessory?: string | null;
  scarfColor?: string;
}): Promise<BrainSnapshot> {
  const profile = await ensureProfileSeeded();
  const state = await reconcileWorld(profile.id);
  const next: WorldState = { ...state };

  if (input.currentLocation !== undefined) {
    if (!LOCATIONS.some((l) => l.id === input.currentLocation)) {
      throw new HttpError(400, "Unknown location.");
    }
    if (!state.locations.includes(input.currentLocation)) {
      throw new HttpError(403, "That location is still locked.");
    }
    next.currentLocation = input.currentLocation;
  }

  if (input.equippedAccessory !== undefined) {
    if (input.equippedAccessory === null) {
      next.equippedAccessory = null;
    } else {
      if (!ACCESSORIES.some((a) => a.id === input.equippedAccessory)) {
        throw new HttpError(400, "Unknown accessory.");
      }
      if (!state.accessories.includes(input.equippedAccessory)) {
        throw new HttpError(403, "Earn this accessory before wearing it.");
      }
      next.equippedAccessory = input.equippedAccessory;
    }
  }

  if (input.scarfColor !== undefined) {
    if (!SCARF_COLORS.includes(input.scarfColor)) {
      throw new HttpError(400, "Choose one of the scarf colours.");
    }
    next.scarfColor = input.scarfColor;
  }

  await db
    .update(companionProfiles)
    .set({ worldState: next, updatedAt: new Date() })
    .where(eq(companionProfiles.id, profile.id));
  return getBrainSnapshot();
}
