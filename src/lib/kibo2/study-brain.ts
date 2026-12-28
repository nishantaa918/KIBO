/**
 * KIBO 2.0 Smart Study Brain — pure, deterministic learning logic.
 * No database access here: every function takes plain data so it can be
 * unit tested and reused on the server (writes) and in the client (views).
 */
import type { BankQuestion } from "./question-bank";

export type TopicStatus = "new" | "learning" | "practiced" | "mastered";
export type ReviewOutcome = "again" | "hard" | "good" | "easy";
export type BattleKind = "subject_boss" | "revision_drill";
export type BrainTabId =
  | "home"
  | "sanctuary"
  | "study"
  | "revision"
  | "battles"
  | "intelligence"
  | "arcade"
  | "world";

export const REVIEW_OUTCOMES: readonly ReviewOutcome[] = ["again", "hard", "good", "easy"];

/** Student-controlled understanding indicator, 1 (lost) to 5 (confident). */
export const SELF_RATING_LABELS: Record<number, string> = {
  1: "Lost",
  2: "Shaky",
  3: "Getting there",
  4: "Solid",
  5: "Confident",
};

const QUALITY: Record<ReviewOutcome, number> = { again: 0, hard: 3, good: 4, easy: 5 };
const MASTERY_DELTA: Record<ReviewOutcome, number> = { again: -15, hard: -3, good: 8, easy: 12 };
const DAY_MS = 86_400_000;

export interface SpacedState {
  mastery: number;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface ReviewComputation extends SpacedState {
  status: TopicStatus;
  nextReviewAt: Date;
  lastReviewedAt: Date;
  masteryDelta: number;
}

export interface ReviewableTopic extends SpacedState {
  id: number;
  name: string;
  subjectName: string;
  selfRating: number;
  status: string;
  nextReviewAt: Date | null;
  lastReviewedAt: Date | null;
}

export interface QueueItem {
  topicId: number;
  name: string;
  subjectName: string;
  effectiveMastery: number;
  overdueDays: number;
}

export interface BattleSummaryLite {
  subjectName: string;
  status: string;
  correctCount: number;
  totalQuestions: number;
  difficulty: number;
  completedAt: Date | null;
}

export interface SubjectProgressItem {
  subjectName: string;
  color: string;
  topicCount: number;
  masteredCount: number;
  averageMastery: number;
  dueCount: number;
  battlesPlayed: number;
  battlesWon: number;
  winRate: number | null;
  lastStudied: Date | null;
}

export interface RecommendationItem {
  id: string;
  kind: "revise" | "simpler" | "study" | "battle" | "new_topic" | "break";
  title: string;
  reason: string;
  subjectName: string | null;
  topicId: number | null;
  priority: 1 | 2 | 3;
  actionLabel: string;
  tab: BrainTabId;
}

export interface MilestoneItem {
  id: string;
  title: string;
  achieved: boolean;
  detail: string;
}

const clampInt = (value: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, Math.round(value)));

/** Blends computed mastery with the student's own rating (40% weight). */
export function effectiveMastery(mastery: number, selfRating: number): number {
  if (selfRating <= 0) return clampInt(mastery);
  return clampInt(mastery * 0.6 + selfRating * 20 * 0.4);
}

export function deriveStatus(mastery: number, repetitions: number): TopicStatus {
  if (repetitions === 0) return "learning";
  if (mastery >= 80 && repetitions >= 3) return "mastered";
  return "practiced";
}

/**
 * SM-2 style spaced repetition. Successful reviews grow the interval;
 * failures reset it to one day and count as a lapse.
 */
export function computeReview(
  state: SpacedState,
  outcome: ReviewOutcome,
  now: Date,
  overdueDays = 0
): ReviewComputation {
  const quality = QUALITY[outcome];
  let { easeFactor, intervalDays, repetitions, lapses } = state;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses += 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else intervalDays = Math.max(1, Math.round(intervalDays * (easeFactor / 100)));
    const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    easeFactor = Math.max(130, Math.round(easeFactor + delta * 100));
    // Very late successful recall is valuable but less certain: shorten growth slightly.
    if (overdueDays > 7) intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
  }

  const mastery = clampInt(state.mastery + MASTERY_DELTA[outcome]);
  return {
    mastery,
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    status: deriveStatus(mastery, repetitions),
    nextReviewAt: new Date(now.getTime() + intervalDays * DAY_MS),
    lastReviewedAt: now,
    masteryDelta: mastery - state.mastery,
  };
}

export function isDueAt(nextReviewAt: Date | null, now: Date): boolean {
  return !!nextReviewAt && nextReviewAt.getTime() <= now.getTime();
}

export function daysOverdue(nextReviewAt: Date | null, now: Date): number {
  if (!nextReviewAt) return 0;
  const diff = now.getTime() - nextReviewAt.getTime();
  return diff <= 0 ? 0 : Math.floor(diff / DAY_MS);
}

export function needsSimplerExplanation(t: {
  mastery: number;
  lapses: number;
  repetitions: number;
}): boolean {
  return t.lapses >= 2 || (t.repetitions >= 1 && t.mastery < 35);
}

/** Topics due now (or earlier), most overdue and weakest first. */
export function buildReviewQueue(topics: ReviewableTopic[], now: Date): QueueItem[] {
  return topics
    .filter((t) => isDueAt(t.nextReviewAt, now))
    .map((t) => ({
      topicId: t.id,
      name: t.name,
      subjectName: t.subjectName,
      effectiveMastery: effectiveMastery(t.mastery, t.selfRating),
      overdueDays: daysOverdue(t.nextReviewAt, now),
    }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.effectiveMastery - b.effectiveMastery);
}

export function computeSubjectProgress(
  subjects: Array<{ name: string; color: string }>,
  topics: ReviewableTopic[],
  battles: BattleSummaryLite[],
  now: Date
): SubjectProgressItem[] {
  return subjects.map((subject) => {
    const subjectTopics = topics.filter((t) => t.subjectName === subject.name);
    const finished = battles.filter(
      (b) => b.subjectName === subject.name && b.status !== "active"
    );
    const won = finished.filter((b) => b.status === "won").length;
    const reviewed = subjectTopics
      .map((t) => t.lastReviewedAt)
      .filter((d): d is Date => d instanceof Date);
    const lastStudied = reviewed.length
      ? reviewed.reduce((latest, d) => (d > latest ? d : latest))
      : null;
    const averageMastery = subjectTopics.length
      ? Math.round(
          subjectTopics.reduce(
            (sum, t) => sum + effectiveMastery(t.mastery, t.selfRating),
            0
          ) / subjectTopics.length
        )
      : 0;

    return {
      subjectName: subject.name,
      color: subject.color,
      topicCount: subjectTopics.length,
      masteredCount: subjectTopics.filter((t) => t.status === "mastered").length,
      averageMastery,
      dueCount: subjectTopics.filter((t) => isDueAt(t.nextReviewAt, now)).length,
      battlesPlayed: finished.length,
      battlesWon: won,
      winRate: finished.length ? Math.round((won / finished.length) * 100) : null,
      lastStudied,
    };
  });
}

/** Progressive, evidence-based difficulty: uses recent battle accuracy when present. */
export function chooseBattleDifficulty(
  recentAccuraciesPct: number[],
  averageMastery: number
): 1 | 2 | 3 {
  if (recentAccuraciesPct.length > 0) {
    const avg =
      recentAccuraciesPct.reduce((sum, a) => sum + a, 0) / recentAccuraciesPct.length;
    if (avg >= 85) return 3;
    if (avg >= 60) return 2;
    return 1;
  }
  if (averageMastery >= 85) return 3;
  if (averageMastery >= 65) return 2;
  return 1;
}

/**
 * Picks battle questions that favour due topics (revision) and the target
 * difficulty, then orders them easy → hard so the challenge escalates.
 */
export function selectBattleQuestions(params: {
  pool: BankQuestion[];
  targetDifficulty: 1 | 2 | 3;
  dueTopics: Set<string>;
  kind: BattleKind;
  count: number;
  random?: () => number;
}): BankQuestion[] {
  const rand = params.random ?? Math.random;
  const scored = params.pool.map((q) => {
    const isDue = params.dueTopics.has(q.topic.toLowerCase());
    let score = 0;
    if (isDue) score += 3;
    if (params.kind === "revision_drill" && !isDue) score -= 4;
    score -= Math.abs(q.difficulty - params.targetDifficulty) * 1.2;
    score += rand() * 0.6;
    return { q, score };
  });

  const chosen = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(params.count, params.pool.length))
    .map((s) => s.q);

  return chosen.sort((a, b) => a.difficulty - b.difficulty);
}

export function generateRecommendations(input: {
  now: Date;
  queue: QueueItem[];
  topics: ReviewableTopic[];
  subjectProgress: SubjectProgressItem[];
  battleableSubjects: string[];
  neglected: Array<{ subjectName: string; reason: string }>;
  todayMinutes: number;
}): RecommendationItem[] {
  const recs: RecommendationItem[] = [];

  const top = input.queue[0];
  if (top) {
    recs.push({
      id: `revise-${top.topicId}`,
      kind: "revise",
      title: `Revise ${top.name}`,
      reason:
        top.overdueDays > 0
          ? `Due ${top.overdueDays} day${top.overdueDays === 1 ? "" : "s"} ago. A short review keeps it in long-term memory.`
          : "Due for review today. Spaced repetition works best when you revisit it now.",
      subjectName: top.subjectName,
      topicId: top.topicId,
      priority: 1,
      actionLabel: "Review now",
      tab: "revision",
    });
  }

  const struggling = input.topics.find((t) => needsSimplerExplanation(t));
  if (struggling) {
    recs.push({
      id: `simpler-${struggling.id}`,
      kind: "simpler",
      title: `Re-learn ${struggling.name} gently`,
      reason:
        "This topic keeps slipping. A simpler explanation and a few quick reviews can help it stick.",
      subjectName: struggling.subjectName,
      topicId: struggling.id,
      priority: 2,
      actionLabel: "Open topic",
      tab: "revision",
    });
  }

  const neglected = input.neglected[0];
  if (neglected) {
    recs.push({
      id: `neglect-${neglected.subjectName}`,
      kind: "study",
      title: `Give ${neglected.subjectName} some attention`,
      reason: neglected.reason,
      subjectName: neglected.subjectName,
      topicId: null,
      priority: 2,
      actionLabel: "Study now",
      tab: "study",
    });
  }

  const weakest = input.subjectProgress
    .filter((s) => s.topicCount > 0 && input.battleableSubjects.includes(s.subjectName))
    .sort((a, b) => a.averageMastery - b.averageMastery)[0];
  if (weakest && weakest.averageMastery < 60) {
    recs.push({
      id: `battle-${weakest.subjectName}`,
      kind: "battle",
      title: `Boss battle: ${weakest.subjectName}`,
      reason: `Average mastery is ${weakest.averageMastery}%. A five-question battle will show exactly where to focus.`,
      subjectName: weakest.subjectName,
      topicId: null,
      priority: 2,
      actionLabel: "Enter battle",
      tab: "battles",
    });
  }

  const fresh = input.topics.find((t) => t.status === "new");
  if (fresh) {
    recs.push({
      id: `new-${fresh.id}`,
      kind: "new_topic",
      title: `Start ${fresh.name}`,
      reason: `${fresh.subjectName} has a topic you haven't studied yet.`,
      subjectName: fresh.subjectName,
      topicId: fresh.id,
      priority: 3,
      actionLabel: "Study now",
      tab: "study",
    });
  }

  if (input.todayMinutes >= 45) {
    recs.push({
      id: "break-today",
      kind: "break",
      title: "Take a five-minute stretch break",
      reason: `You've studied ${input.todayMinutes} minutes today. Rest helps memories consolidate.`,
      subjectName: null,
      topicId: null,
      priority: 3,
      actionLabel: "Visit sanctuary",
      tab: "sanctuary",
    });
  }

  if (input.topics.length === 0) {
    recs.push({
      id: "first-topic",
      kind: "study",
      title: "Log your first topic",
      reason: "Name the topic in Study Studio and KIBO will begin scheduling its revisions.",
      subjectName: null,
      topicId: null,
      priority: 3,
      actionLabel: "Open Study Studio",
      tab: "study",
    });
  }

  return recs.sort((a, b) => a.priority - b.priority).slice(0, 5);
}

export function computeMilestones(input: {
  totalSessions: number;
  masteredTopics: number;
  reviewsDone: number;
  bossWins: number;
  longestStreak: number;
  subjectsStudied: number;
  accessoriesOwned: number;
}): MilestoneItem[] {
  const items: Array<{ id: string; title: string; target: number; current: number; unit: string }> = [
    { id: "first-session", title: "First focus session", target: 1, current: input.totalSessions, unit: "session" },
    { id: "first-mastery", title: "First topic mastered", target: 1, current: input.masteredTopics, unit: "topic" },
    { id: "ten-reviews", title: "Ten spaced reviews", target: 10, current: input.reviewsDone, unit: "review" },
    { id: "first-boss", title: "First boss defeated", target: 1, current: input.bossWins, unit: "battle" },
    { id: "three-subjects", title: "Studied three subjects", target: 3, current: input.subjectsStudied, unit: "subject" },
    { id: "week-streak", title: "Seven-day streak", target: 7, current: input.longestStreak, unit: "day" },
    { id: "wardrobe", title: "Earned two accessories", target: 2, current: input.accessoriesOwned, unit: "accessory" },
  ];
  return items.map((m) => ({
    id: m.id,
    title: m.title,
    achieved: m.current >= m.target,
    detail: `${Math.min(m.current, m.target)}/${m.target} ${m.unit}${m.target === 1 ? "" : "s"}`,
  }));
}

export function computeKiboStatus(input: {
  isSleeping: boolean;
  energy: number;
  overdueCount: number;
  todayMinutes: number;
  lastBattleOutcome: "won" | "lost" | null;
}): { mood: string; line: string; tone: "rest" | "hopeful" | "proud" | "curious" | "calm" } {
  if (input.isSleeping) {
    return { mood: "Resting", tone: "rest", line: "Resting on my cushion. I'll be right here when you're ready." };
  }
  if (input.energy < 25) {
    return { mood: "Tired", tone: "rest", line: "I'm running low on energy. A treat or a little rest would help me." };
  }
  if (input.overdueCount > 0) {
    return {
      mood: "Hopeful",
      tone: "hopeful",
      line: `${input.overdueCount} memor${input.overdueCount === 1 ? "y is" : "ies are"} waiting to be revisited. No rush: one at a time.`,
    };
  }
  if (input.lastBattleOutcome === "lost") {
    return { mood: "Calm", tone: "calm", line: "Our last battle was tough, but every question taught us something. We can revisit it gently." };
  }
  if (input.todayMinutes >= 45) {
    return { mood: "Proud", tone: "proud", line: "We've studied a lot today. Stretch, hydrate, and enjoy the rest you've earned." };
  }
  if (input.todayMinutes > 0) {
    return { mood: "Proud", tone: "proud", line: "Good focus today. Keep going at your own pace." };
  }
  return { mood: "Curious", tone: "curious", line: "What shall we explore today?" };
}

/** Correct answers as a percentage of questions asked (0 when nothing was asked). */
export function accuracyPct(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}
