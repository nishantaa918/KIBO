import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export interface StudyPreferences {
  preferredDuration: number;
  studyStyle: "balanced" | "deep_focus" | "short_sprints";
  preferredTimeOfDay: "morning" | "afternoon" | "evening" | "flexible";
  dailyTargetMinutes: number;
}

export interface EnvironmentState {
  timeOverride: "auto" | "morning" | "afternoon" | "evening" | "night";
  weather: "clear" | "rain" | "fireflies" | "snow";
  season: "spring" | "summer" | "autumn" | "winter";
  lampOn: boolean;
  ambience: "off" | "rain" | "hearth" | "chimes";
  ambienceVolume: number;
  equippedDecor: string[];
  plantHydration: number;
  lastPlantWateredAt: string | null;
}

export interface NotificationSettings {
  studyRemindersEnabled: boolean;
  missionRemindersEnabled: boolean;
  achievementNotificationsEnabled: boolean;
  routineNotificationsEnabled: boolean;
  reminderTime: string; // HH:MM 24h
  quietHoursEnabled: boolean;
  quietStart: string; // HH:MM 24h
  quietEnd: string; // HH:MM 24h
  desktopEnabled: boolean;
}

export const DEFAULT_STUDY_PREFERENCES: StudyPreferences = {
  preferredDuration: 25,
  studyStyle: "balanced",
  preferredTimeOfDay: "flexible",
  dailyTargetMinutes: 45,
};

export const DEFAULT_ENVIRONMENT_STATE: EnvironmentState = {
  timeOverride: "auto",
  weather: "clear",
  season: "spring",
  lampOn: true,
  ambience: "off",
  ambienceVolume: 0.35,
  equippedDecor: ["cozy_rug"],
  plantHydration: 75,
  lastPlantWateredAt: null,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  studyRemindersEnabled: true,
  missionRemindersEnabled: true,
  achievementNotificationsEnabled: true,
  routineNotificationsEnabled: true,
  reminderTime: "18:00",
  quietHoursEnabled: true,
  quietStart: "22:00",
  quietEnd: "08:00",
  desktopEnabled: false,
};

export interface WorldState {
  locations: string[];
  currentLocation: string;
  accessories: string[];
  equippedAccessory: string | null;
  scarfColor: string;
}

export const DEFAULT_WORLD_STATE: WorldState = {
  locations: ["sanctuary"],
  currentLocation: "sanctuary",
  accessories: [],
  equippedAccessory: null,
  scarfColor: "#4A5D8F",
};

export const companionProfiles = pgTable("companion_profiles", {
  id: serial("id").primaryKey(),
  nickname: text("nickname"),
  petName: text("pet_name").notNull().default("Kibo"),
  theme: text("theme").notNull().default("light"),
  points: integer("points").notNull().default(120),
  totalPointsEarned: integer("total_points_earned").notNull().default(120),
  level: integer("level").notNull().default(1),
  xp: integer("xp").notNull().default(0),
  energy: integer("energy").notNull().default(84),
  happiness: integer("happiness").notNull().default(86),
  isSleeping: boolean("is_sleeping").notNull().default(false),
  sleepStartedAt: timestamp("sleep_started_at"),
  currentStreak: integer("current_streak").notNull().default(0),
  longestStreak: integer("longest_streak").notNull().default(0),
  lastStudyDate: text("last_study_date"),
  lastInteractionAt: timestamp("last_interaction_at").notNull().defaultNow(),

  // Evolving Pet Personality (0-100)
  curiosity: integer("curiosity").notNull().default(44),
  playfulness: integer("playfulness").notNull().default(40),
  discipline: integer("discipline").notNull().default(38),
  confidence: integer("confidence").notNull().default(36),
  friendliness: integer("friendliness").notNull().default(46),

  studyPreferences: jsonb("study_preferences")
    .$type<StudyPreferences>()
    .notNull()
    .default(DEFAULT_STUDY_PREFERENCES),
  environmentState: jsonb("environment_state")
    .$type<EnvironmentState>()
    .notNull()
    .default(DEFAULT_ENVIRONMENT_STATE),
  notificationSettings: jsonb("notification_settings")
    .$type<NotificationSettings>()
    .notNull()
    .default(DEFAULT_NOTIFICATION_SETTINGS),

  unlockedDecor: jsonb("unlocked_decor")
    .$type<string[]>()
    .notNull()
    .default(["cozy_rug"]),
  treatInventory: jsonb("treat_inventory")
    .$type<Record<string, number>>()
    .notNull()
    .default({ honey_biscuit: 2, matcha_mochi: 1 }),
  recentDialogueIds: jsonb("recent_dialogue_ids")
    .$type<string[]>()
    .notNull()
    .default([]),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  worldState: jsonb("world_state")
    .$type<WorldState>()
    .notNull()
    .default(DEFAULT_WORLD_STATE),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color").notNull().default("#3A7D5C"),
  icon: text("icon").notNull().default("book"),
  weeklyTargetMinutes: integer("weekly_target_minutes").notNull().default(90),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const learningGoals = pgTable("learning_goals", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id").references(() => subjects.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  targetType: text("target_type").notNull().default("minutes"), // 'minutes' | 'sessions'
  targetValue: integer("target_value").notNull(),
  currentValue: integer("current_value").notNull().default(0),
  dueDate: text("due_date"),
  status: text("status").notNull().default("active"), // 'active' | 'completed' | 'archived'
  rewardClaimed: boolean("reward_claimed").notNull().default(false),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const studySessions = pgTable("study_sessions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id").references(() => subjects.id, {
    onDelete: "set null",
  }),
  subjectName: text("subject_name").notNull(),
  goalId: integer("goal_id").references(() => learningGoals.id, {
    onDelete: "set null",
  }),
  topic: text("topic").notNull().default(""),
  notes: text("notes").notNull().default(""),
  durationMinutes: integer("duration_minutes").notNull(),
  focusRating: integer("focus_rating").notNull().default(4),
  mode: text("mode").notNull().default("timer"), // 'timer' | 'manual'
  pointsEarned: integer("points_earned").notNull().default(0),
  completedAt: timestamp("completed_at").notNull().defaultNow(),
});

export const dailyMissions = pgTable("daily_missions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  missionDate: text("mission_date").notNull(),
  missionKey: text("mission_key").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  targetSubjectName: text("target_subject_name"),
  targetGoalId: integer("target_goal_id"),
  targetCount: integer("target_count").notNull().default(1),
  progressCount: integer("progress_count").notNull().default(0),
  rewardPoints: integer("reward_points").notNull().default(30),
  status: text("status").notNull().default("active"), // 'active' | 'completed'
  rewardClaimed: boolean("reward_claimed").notNull().default(false),
  completedAt: timestamp("completed_at"),
  claimedAt: timestamp("claimed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const achievements = pgTable(
  "achievements",
  {
    id: serial("id").primaryKey(),
    profileId: integer("profile_id")
      .notNull()
      .references(() => companionProfiles.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    rewardPoints: integer("reward_points").notNull().default(40),
    unlockedAt: timestamp("unlocked_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("achievements_profile_code_idx").on(table.profileId, table.code),
  ]
);

export const petInteractions = pgTable("pet_interactions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  summary: text("summary").notNull(),
  personalityDelta: jsonb("personality_delta").$type<Record<string, number>>(),
  pointsDelta: integer("points_delta").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const gameRecords = pgTable("game_records", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  gameType: text("game_type").notNull(),
  difficulty: text("difficulty").notNull(),
  score: integer("score").notNull(),
  accuracy: integer("accuracy").notNull().default(100),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  pointsEarned: integer("points_earned").notNull().default(0),
  sessionToken: text("session_token").notNull().unique(),
  completedAt: timestamp("completed_at").notNull().defaultNow(),
});

export const notificationsLog = pgTable("notifications_log", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const rewardClaims = pgTable("reward_claims", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  claimKey: text("claim_key").notNull().unique(),
  source: text("source").notNull(),
  pointsAwarded: integer("points_awarded").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export interface BattleQuestionRecord {
  bankId: string;
  topic: string;
  difficulty: number;
  prompt: string;
  options: string[];
  answerIndex: number;
  hint: string;
  explanation: string;
  simpler: string;
}

export interface BattleAnswerRecord {
  questionIndex: number;
  choice: number;
  correct: boolean;
  attempts: number;
  usedSimpler: boolean;
}

/** Topics a student is learning. Each topic carries spaced-repetition state. */
export const topics = pgTable(
  "topics",
  {
    id: serial("id").primaryKey(),
    profileId: integer("profile_id")
      .notNull()
      .references(() => companionProfiles.id, { onDelete: "cascade" }),
    subjectName: text("subject_name").notNull(),
    name: text("name").notNull(),
    mastery: integer("mastery").notNull().default(0), // 0-100 computed from reviews
    selfRating: integer("self_rating").notNull().default(0), // 0 = unrated, 1-5 student-controlled
    status: text("status").notNull().default("new"), // new | learning | practiced | mastered
    easeFactor: integer("ease_factor").notNull().default(250), // SM-2 ease x100
    intervalDays: integer("interval_days").notNull().default(0),
    repetitions: integer("repetitions").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    studyMinutes: integer("study_minutes").notNull().default(0),
    lastReviewedAt: timestamp("last_reviewed_at"),
    nextReviewAt: timestamp("next_review_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("topics_profile_subject_name_idx").on(
      table.profileId,
      table.subjectName,
      table.name
    ),
  ]
);

/** Immutable revision/learning history used for analytics and scheduling audits. */
export const topicReviews = pgTable("topic_reviews", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  topicId: integer("topic_id")
    .notNull()
    .references(() => topics.id, { onDelete: "cascade" }),
  outcome: text("outcome").notNull(), // again | hard | good | easy
  source: text("source").notNull().default("revision"), // revision | study | battle
  previousMastery: integer("previous_mastery").notNull(),
  newMastery: integer("new_mastery").notNull(),
  intervalDays: integer("interval_days").notNull(),
  wasOverdue: boolean("was_overdue").notNull().default(false),
  reviewedAt: timestamp("reviewed_at").notNull().defaultNow(),
});

/** Boss battles: server holds the answer key; clients never receive answerIndex. */
export const bossBattles = pgTable("boss_battles", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => companionProfiles.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("subject_boss"), // subject_boss | revision_drill
  subjectName: text("subject_name").notNull(),
  bossName: text("boss_name").notNull(),
  difficulty: integer("difficulty").notNull().default(1),
  questions: jsonb("questions").$type<BattleQuestionRecord[]>().notNull(),
  answers: jsonb("answers").$type<BattleAnswerRecord[]>().notNull().default([]),
  currentIndex: integer("current_index").notNull().default(0),
  currentAttempts: integer("current_attempts").notNull().default(0),
  bossHp: integer("boss_hp").notNull().default(100),
  bossMaxHp: integer("boss_max_hp").notNull().default(100),
  playerHp: integer("player_hp").notNull().default(100),
  correctCount: integer("correct_count").notNull().default(0),
  totalQuestions: integer("total_questions").notNull(),
  status: text("status").notNull().default("active"), // active | won | lost
  xpAwarded: integer("xp_awarded").notNull().default(0),
  pointsAwarded: integer("points_awarded").notNull().default(0),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type Topic = typeof topics.$inferSelect;
export type TopicReview = typeof topicReviews.$inferSelect;
export type BossBattle = typeof bossBattles.$inferSelect;

export type CompanionProfile = typeof companionProfiles.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type LearningGoal = typeof learningGoals.$inferSelect;
export type StudySession = typeof studySessions.$inferSelect;
export type DailyMission = typeof dailyMissions.$inferSelect;
export type Achievement = typeof achievements.$inferSelect;
export type PetInteraction = typeof petInteractions.$inferSelect;
export type GameRecord = typeof gameRecords.$inferSelect;
export type NotificationItem = typeof notificationsLog.$inferSelect;
