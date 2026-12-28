/**
 * Client-safe view types for KIBO 2.0. Contains NO database imports so the
 * browser bundle never pulls in server code.
 */

export type BrainTab =
  | "home"
  | "sanctuary"
  | "study"
  | "revision"
  | "battles"
  | "intelligence"
  | "arcade"
  | "world";

export type ReviewOutcomeView = "again" | "hard" | "good" | "easy";
export type BattleKindView = "subject_boss" | "revision_drill";

export interface TopicView {
  id: number;
  subjectName: string;
  name: string;
  mastery: number;
  effectiveMastery: number;
  selfRating: number;
  status: "new" | "learning" | "practiced" | "mastered";
  repetitions: number;
  lapses: number;
  intervalDays: number;
  nextReviewAt: string | null;
  lastReviewedAt: string | null;
  studyMinutes: number;
  overdueDays: number;
  isDue: boolean;
  needsSimpler: boolean;
  simplerExplanation: string | null;
}

export interface QueueItemView {
  topicId: number;
  name: string;
  subjectName: string;
  effectiveMastery: number;
  overdueDays: number;
}

export interface SubjectProgressView {
  subjectName: string;
  color: string;
  topicCount: number;
  masteredCount: number;
  averageMastery: number;
  dueCount: number;
  battlesPlayed: number;
  battlesWon: number;
  winRate: number | null;
  lastStudied: string | null;
}

export interface RecommendationView {
  id: string;
  kind: "revise" | "simpler" | "study" | "battle" | "new_topic" | "break";
  title: string;
  reason: string;
  subjectName: string | null;
  topicId: number | null;
  priority: 1 | 2 | 3;
  actionLabel: string;
  tab: BrainTab;
}

export interface MilestoneView {
  id: string;
  title: string;
  achieved: boolean;
  detail: string;
}

export interface BattleSummaryView {
  id: number;
  kind: BattleKindView;
  subjectName: string;
  bossName: string;
  difficulty: number;
  status: "active" | "won" | "lost";
  correctCount: number;
  totalQuestions: number;
  xpAwarded: number;
  pointsAwarded: number;
  startedAt: string;
  completedAt: string | null;
}

export interface BattleQuestionView {
  index: number;
  prompt: string;
  options: string[];
  topic: string;
  difficulty: number;
}

export interface BattleReviewItem {
  questionIndex: number;
  prompt: string;
  topic: string;
  chosen: string | null;
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  usedSimpler: boolean;
}

export interface BattleView extends BattleSummaryView {
  bossHp: number;
  bossMaxHp: number;
  playerHp: number;
  playerMaxHp: number;
  currentIndex: number;
  currentAttempts: number;
  currentQuestion: BattleQuestionView | null;
  review: BattleReviewItem[];
}

export interface BattleResultView {
  correct: boolean;
  advanced: boolean;
  revealed: boolean;
  hint: string | null;
  explanation: string | null;
  simpler: string | null;
  correctAnswer: string | null;
}

export interface ReviewHistoryView {
  id: number;
  topicName: string;
  subjectName: string;
  outcome: string;
  source: string;
  reviewedAt: string;
  masteryDelta: number;
}

export interface KiboStatusView {
  mood: string;
  line: string;
  tone: "rest" | "hopeful" | "proud" | "curious" | "calm";
}

export interface WorldLocationView {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  unlockHint: string;
  wall: string;
  floor: string;
  accent: string;
}

export interface AccessoryView {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  unlockHint: string;
}

export interface WorldView {
  currentLocation: string;
  equippedAccessory: string | null;
  scarfColor: string;
  scarfColors: string[];
  locations: WorldLocationView[];
  accessories: AccessoryView[];
}

export interface BrainSnapshot {
  generatedAt: string;
  topics: TopicView[];
  reviewQueue: QueueItemView[];
  dueCount: number;
  overdueCount: number;
  subjectProgress: SubjectProgressView[];
  recommendations: RecommendationView[];
  milestones: MilestoneView[];
  battles: BattleSummaryView[];
  battleableSubjects: string[];
  reviewHistory: ReviewHistoryView[];
  kiboStatus: KiboStatusView;
  todayMinutes: number;
  suggestBreak: boolean;
  world: WorldView;
}

export type ApiCall = <T = unknown>(
  path: string,
  options?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }
) => Promise<T>;
