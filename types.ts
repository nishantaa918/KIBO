export type SubjectKey =
  | "physics"
  | "chemistry"
  | "mathematics"
  | "biology"
  | "coding"
  | "other";

export type KiboMood =
  | "Happy"
  | "Excited"
  | "Curious"
  | "Sleepy"
  | "Tired"
  | "Sleeping";

export type KiboAction = "pet" | "play" | "treat" | "sleep" | "wake";

export interface KiboStats {
  energy: number;
  happiness: number;
  sleeping: boolean;
  mood: KiboMood;
  lastInteractionAt: string | null;
  lastFedAt: string | null;
}

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
}

export interface Achievement extends AchievementDef {
  unlockedAt: string | null;
}

export interface DayPoint {
  date: string;
  label: string;
  minutes: number;
  sessions: number;
}

export interface SessionRow {
  id: number;
  subject: SubjectKey;
  durationMin: number;
  elapsedSec: number;
  completed: boolean;
  startedAt: string;
  endedAt: string;
}

export interface SubjectTotals {
  minutes: number;
  sessions: number;
}

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  intoLevel: number;
  needForNext: number;
  progress: number;
}

export interface Progress {
  xp: number;
  level: LevelInfo;
  totalSessions: number;
  totalMinutes: number;
  todayMinutes: number;
  todaySessions: number;
  streak: number;
  bestStreak: number;
  history: DayPoint[];
  subjects: Record<SubjectKey, SubjectTotals>;
  achievements: Achievement[];
  recent: SessionRow[];
  kibo: KiboStats;
}

export interface SessionResult {
  progress: Progress;
  unlocked: AchievementDef[];
  leveledUp: boolean;
}

export interface InteractResult {
  kibo: KiboStats;
  tired: boolean;
  full: boolean;
}
