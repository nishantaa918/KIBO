import assert from "node:assert/strict";
import test from "node:test";
import {
  BOSS_NAMES,
  QUESTION_BANK,
  bankForSubject,
  simplerExplanationFor,
} from "../src/lib/kibo2/question-bank";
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
  needsSimplerExplanation,
  selectBattleQuestions,
  type ReviewableTopic,
  type SpacedState,
} from "../src/lib/kibo2/study-brain";
import { ACCESSORIES, LOCATIONS, computeWorldUnlocks, SCARF_COLORS } from "../src/lib/kibo2/world";
import { HttpError, requireEnum, requireInt, requireString } from "../src/lib/kibo2/validation";
import { ACHIEVEMENT_CATALOG } from "../src/lib/kibo/constants";
import { evaluateNewAchievements } from "../src/lib/kibo/achievements-engine";
import { DEFAULT_WORLD_STATE, type CompanionProfile } from "../src/db/schema";

const DAY = 86_400_000;
const NOW = new Date(2026, 3, 20, 12, 0, 0);
const FRESH: SpacedState = { mastery: 0, easeFactor: 250, intervalDays: 0, repetitions: 0, lapses: 0 };

function topic(overrides: Partial<ReviewableTopic> & { id: number; name: string }): ReviewableTopic {
  return {
    subjectName: "Mathematics",
    mastery: 50,
    selfRating: 0,
    status: "practiced",
    easeFactor: 250,
    intervalDays: 1,
    repetitions: 1,
    lapses: 0,
    nextReviewAt: null,
    lastReviewedAt: null,
    ...overrides,
  };
}

test("SM-2 schedule grows intervals on success and resets on failure", () => {
  const first = computeReview(FRESH, "good", NOW);
  assert.equal(first.intervalDays, 1);
  assert.equal(first.repetitions, 1);
  assert.equal(first.nextReviewAt.getTime(), NOW.getTime() + DAY);

  const second = computeReview(first, "good", NOW);
  assert.equal(second.intervalDays, 3, "second success schedules 3 days");

  const third = computeReview(second, "good", NOW);
  assert.ok(third.intervalDays > 3, "third success grows the interval using ease factor");

  const failed = computeReview(third, "again", NOW);
  assert.equal(failed.intervalDays, 1);
  assert.equal(failed.repetitions, 0);
  assert.equal(failed.lapses, third.lapses + 1);
});

test("Mastery moves with outcomes and stays within 0-100", () => {
  const up = computeReview({ ...FRESH, mastery: 95 }, "easy", NOW);
  assert.equal(up.mastery, 100);
  const down = computeReview({ ...FRESH, mastery: 5 }, "again", NOW);
  assert.equal(down.mastery, 0);
  assert.equal(down.masteryDelta, -5);
});

test("Topics become mastered only after sustained recall", () => {
  let state: SpacedState = { ...FRESH, mastery: 70 };
  let status = computeReview(state, "good", NOW).status;
  assert.notEqual(status, "mastered", "one success is not mastery");
  for (let i = 0; i < 4; i++) {
    const r = computeReview(state, "easy", NOW);
    state = r;
    status = r.status;
  }
  assert.equal(status, "mastered");
});

test("Student self-rating blends into effective mastery", () => {
  assert.equal(effectiveMastery(50, 0), 50);
  assert.equal(effectiveMastery(50, 5), 70); // 0.6*50 + 0.4*100
  assert.equal(effectiveMastery(100, 1), 68); // 0.6*100 + 0.4*20
});

test("Overdue detection and review queue ordering", () => {
  assert.equal(daysOverdue(new Date(NOW.getTime() - 3 * DAY - 1000), NOW), 3);
  assert.equal(daysOverdue(new Date(NOW.getTime() + DAY), NOW), 0);

  const topics = [
    topic({ id: 1, name: "Not due", nextReviewAt: new Date(NOW.getTime() + DAY) }),
    topic({ id: 2, name: "Overdue weak", mastery: 20, nextReviewAt: new Date(NOW.getTime() - 2 * DAY) }),
    topic({ id: 3, name: "Overdue strong", mastery: 90, nextReviewAt: new Date(NOW.getTime() - 2 * DAY) }),
    topic({ id: 4, name: "Very overdue", mastery: 60, nextReviewAt: new Date(NOW.getTime() - 9 * DAY) }),
  ];
  const queue = buildReviewQueue(topics, NOW);
  assert.deepEqual(queue.map((q) => q.topicId), [4, 2, 3], "most overdue first, weaker first on ties");
});

test("Adaptive difficulty uses real battle accuracy before falling back to mastery", () => {
  assert.equal(chooseBattleDifficulty([], 30), 1);
  assert.equal(chooseBattleDifficulty([], 70), 2);
  assert.equal(chooseBattleDifficulty([], 90), 3);
  assert.equal(chooseBattleDifficulty([40], 95), 1, "poor recent results lower difficulty");
  assert.equal(chooseBattleDifficulty([90, 100], 10), 3, "strong recent results raise difficulty");
  assert.equal(accuracyPct(3, 5), 60);
});

test("Battle questions escalate from easy to hard and favour due topics", () => {
  const pool = bankForSubject("Mathematics");
  const picked = selectBattleQuestions({
    pool,
    targetDifficulty: 2,
    dueTopics: new Set(["derivatives"]),
    kind: "revision_drill",
    count: 5,
    random: () => 0,
  });
  assert.equal(picked.length, 5);
  for (let i = 1; i < picked.length; i++) {
    assert.ok(picked[i].difficulty >= picked[i - 1].difficulty, "progressive order");
  }
  assert.ok(picked.some((q) => q.topic === "Derivatives"), "due topic is included");
});

test("Question bank integrity: valid answers, four options, boss names, simpler text", () => {
  const ids = new Set<string>();
  for (const q of QUESTION_BANK) {
    assert.ok(!ids.has(q.id), `duplicate id ${q.id}`);
    ids.add(q.id);
    assert.equal(q.options.length, 4, `${q.id} has four options`);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < 4, `${q.id} answer index valid`);
    assert.ok(q.hint && q.explanation && q.simpler, `${q.id} has teaching text`);
    assert.equal(new Set(q.options).size, 4, `${q.id} options are distinct`);
  }
  for (const subject of ["Mathematics", "Computer Science", "Literature", "Biology"]) {
    assert.ok(bankForSubject(subject).length >= 3, `${subject} has enough questions`);
    assert.ok(BOSS_NAMES[subject.toLowerCase()], `${subject} has a guardian`);
  }
  assert.ok(simplerExplanationFor("Biology", "Cells")?.length, "simpler explanation found");
  assert.equal(simplerExplanationFor("Biology", "Unknown topic"), null);
});

test("Struggle detection flags repeated lapses and low mastery", () => {
  assert.equal(needsSimplerExplanation({ mastery: 60, lapses: 2, repetitions: 0 }), true);
  assert.equal(needsSimplerExplanation({ mastery: 20, lapses: 0, repetitions: 1 }), true);
  assert.equal(needsSimplerExplanation({ mastery: 60, lapses: 0, repetitions: 2 }), false);
});

test("Recommendations are driven by real revision and battle data", () => {
  const topics = [
    topic({ id: 7, name: "Derivatives", mastery: 20, repetitions: 2, lapses: 2, nextReviewAt: new Date(NOW.getTime() - DAY) }),
    topic({ id: 8, name: "Probability", mastery: 40, status: "new", repetitions: 0 }),
  ];
  const queue = buildReviewQueue(topics, NOW);
  const progress = computeSubjectProgress(
    [{ name: "Mathematics", color: "#000" }],
    topics,
    [],
    NOW
  );
  const recs = generateRecommendations({
    now: NOW,
    queue,
    topics,
    subjectProgress: progress,
    battleableSubjects: ["Mathematics"],
    neglected: [],
    todayMinutes: 0,
  });
  assert.equal(recs[0].kind, "revise", "overdue topic is the first recommendation");
  assert.equal(recs[0].topicId, 7);
  assert.ok(recs.some((r) => r.kind === "simpler"), "struggling topic gets a simpler-explanation recommendation");
  assert.ok(recs.some((r) => r.kind === "battle"), "weak subject gets a battle recommendation");
  assert.ok(recs.some((r) => r.kind === "break") === false, "no break suggestion below 45 minutes");

  const breakRecs = generateRecommendations({
    now: NOW,
    queue: [],
    topics: [],
    subjectProgress: [],
    battleableSubjects: [],
    neglected: [],
    todayMinutes: 50,
  });
  assert.ok(breakRecs.some((r) => r.kind === "break"), "break suggested after long study");
});

test("Subject progress is computed from actual topics and battles", () => {
  const topics = [
    topic({ id: 1, name: "Algebra", mastery: 80, status: "mastered", lastReviewedAt: NOW }),
    topic({ id: 2, name: "Geometry", mastery: 40, subjectName: "Biology" }),
  ];
  const battles = [
    { subjectName: "Mathematics", status: "won", correctCount: 4, totalQuestions: 5, difficulty: 1, completedAt: NOW },
    { subjectName: "Mathematics", status: "lost", correctCount: 2, totalQuestions: 5, difficulty: 1, completedAt: NOW },
    { subjectName: "Mathematics", status: "active", correctCount: 0, totalQuestions: 5, difficulty: 1, completedAt: null },
  ];
  const [math] = computeSubjectProgress([{ name: "Mathematics", color: "#111" }], topics, battles, NOW);
  assert.equal(math.topicCount, 1);
  assert.equal(math.masteredCount, 1);
  assert.equal(math.battlesPlayed, 2, "active battles are excluded");
  assert.equal(math.battlesWon, 1);
  assert.equal(math.winRate, 50);
});

test("KIBO status never shames and reflects real state", () => {
  const sleeping = computeKiboStatus({ isSleeping: true, energy: 80, overdueCount: 0, todayMinutes: 0, lastBattleOutcome: null });
  assert.equal(sleeping.tone, "rest");
  const lost = computeKiboStatus({ isSleeping: false, energy: 80, overdueCount: 0, todayMinutes: 0, lastBattleOutcome: "lost" });
  assert.equal(lost.tone, "calm");
  assert.ok(!/fail|shame|bad|lazy|guilt/i.test(lost.line), "no shaming language");
  const hopeful = computeKiboStatus({ isSleeping: false, energy: 80, overdueCount: 2, todayMinutes: 0, lastBattleOutcome: null });
  assert.equal(hopeful.tone, "hopeful");
});

test("Milestones report achieved and in-progress states", () => {
  const items = computeMilestones({
    totalSessions: 1,
    masteredTopics: 0,
    reviewsDone: 3,
    bossWins: 1,
    longestStreak: 7,
    subjectsStudied: 1,
    accessoriesOwned: 0,
  });
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.equal(byId["first-session"].achieved, true);
  assert.equal(byId["first-boss"].achieved, true);
  assert.equal(byId["ten-reviews"].achieved, false);
  assert.equal(byId["ten-reviews"].detail, "3/10 reviews");
});

test("World unlocks are derived from genuine achievements and level", () => {
  const none = computeWorldUnlocks({ achievementCodes: new Set(), level: 1 });
  assert.deepEqual(none.locations, ["sanctuary"]);
  assert.deepEqual(none.accessories, []);

  const some = computeWorldUnlocks({
    achievementCodes: new Set(["first_study", "first_boss"]),
    level: 1,
  });
  assert.ok(some.locations.includes("library"));
  assert.ok(some.locations.includes("study_hall"));
  assert.ok(some.accessories.includes("scholar_scarf"));

  const leveled = computeWorldUnlocks({ achievementCodes: new Set(), level: 3 });
  assert.ok(leveled.locations.includes("observatory"), "level 3 opens the observatory");

  assert.equal(LOCATIONS.length >= 5, true);
  assert.ok(ACCESSORIES.every((a) => ACHIEVEMENT_CATALOG.some((c) => c.code === a.achievementCode)),
    "every accessory maps to a real achievement");
  assert.ok(SCARF_COLORS.length >= 4);
});

test("New KIBO 2.0 achievements unlock from brain statistics", () => {
  const profile = {
    id: 1,
    currentStreak: 0,
    longestStreak: 0,
    unlockedDecor: ["cozy_rug"],
    level: 1,
    worldState: DEFAULT_WORLD_STATE,
  } as unknown as CompanionProfile;
  const unlocked = evaluateNewAchievements({
    profile,
    existingAchievements: [],
    sessions: [],
    goals: [],
    gameRecords: [],
    missions: [],
    interactions: [],
    brain: { bossWins: 1, reviewsDone: 10, masteredTopics: 3, locationsUnlocked: 3, accessoriesOwned: 2 },
  });
  const codes = new Set(unlocked.map((a) => a.code));
  for (const code of ["first_boss", "revision_keeper", "topic_master", "world_explorer", "accessory_collector"]) {
    assert.ok(codes.has(code), `${code} unlocks`);
  }
  assert.ok(!codes.has("boss_slayer"));
});

test("Input validators reject malformed values with HTTP 400", () => {
  assert.equal(requireString("  hello ", "Name"), "hello");
  assert.throws(() => requireString("   ", "Name"), (err: unknown) => err instanceof HttpError && err.status === 400);
  assert.throws(() => requireInt(9, "Choice", 0, 3), (err: unknown) => err instanceof HttpError);
  assert.equal(requireInt("2", "Choice", 0, 3), 2);
  assert.throws(() => requireEnum("nope", "Outcome", ["again", "good"] as const));
  assert.equal(requireEnum("good", "Outcome", ["again", "good"] as const), "good");
});

test("Accuracy helper handles empty battles safely", () => {
  assert.equal(accuracyPct(0, 0), 0);
  assert.equal(accuracyPct(5, 5), 100);
});
