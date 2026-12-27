import { eq } from "drizzle-orm";
import { db } from "@/db";
import { achievements, kiboState, sessions } from "@/db/schema";
import type { KiboStateRow, SessionRow } from "@/db/schema";
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  type AchievementInput,
} from "./achievements";
import { dayKeyOf, lastNDays, localHour, prevDayKey } from "./dates";
import { clamp, computeMood, decayKibo } from "./kibo";
import { levelInfo, xpForSession } from "./levels";
import { emptySubjectTotals } from "./subjects";
import type {
  KiboStats,
  Progress,
  SessionRow as SessionDto,
  SubjectKey,
} from "./types";

/** Reads KIBO's single-row state, creating it on first use and applying time-based decay. */
export async function readKiboState(now = new Date()) {
  let rows = await db.select().from(kiboState).where(eq(kiboState.id, 1));
  if (rows.length === 0) {
    await db.insert(kiboState).values({ id: 1, updatedAt: now }).onConflictDoNothing();
    rows = await db.select().from(kiboState).where(eq(kiboState.id, 1));
  }
  const row = rows[0];
  const hours = Math.max(0, (now.getTime() - row.updatedAt.getTime()) / 3_600_000);
  const decayed = decayKibo(row.energy, row.happiness, row.sleeping, hours);
  return {
    ...row,
    energy: Math.round(decayed.energy),
    happiness: Math.round(decayed.happiness),
  };
}

export async function writeKiboState(
  patch: Partial<
    Pick<
      KiboStateRow,
      "energy" | "happiness" | "sleeping" | "lastFedAt" | "lastInteractionAt"
    >
  >,
  now = new Date()
) {
  await db
    .insert(kiboState)
    .values({ id: 1, updatedAt: now, ...patch })
    .onConflictDoUpdate({ target: kiboState.id, set: { ...patch, updatedAt: now } });
}

export function toKiboStats(
  row: KiboStateRow & { energy: number; happiness: number },
  now = new Date()
): KiboStats {
  const inactiveMin = row.lastInteractionAt
    ? (now.getTime() - row.lastInteractionAt.getTime()) / 60_000
    : 0;
  return {
    energy: Math.round(row.energy),
    happiness: Math.round(row.happiness),
    sleeping: row.sleeping,
    mood: computeMood(row.energy, row.happiness, row.sleeping, inactiveMin),
    lastInteractionAt: row.lastInteractionAt?.toISOString() ?? null,
    lastFedAt: row.lastFedAt?.toISOString() ?? null,
  };
}

export function buildProgress(
  rows: SessionRow[],
  unlocked: { key: string; unlockedAt: Date }[],
  kibo: KiboStats,
  tz: number,
  now = new Date()
): Progress {
  const history = lastNDays(14, tz, now);
  const byDay = new Map(history.map((h) => [h.date, h]));
  const subjects = emptySubjectTotals();

  let xp = 0;
  let totalMinutes = 0;
  let totalSessions = 0;
  const streakByDay = new Map<string, number>();
  const dayKeys = new Set<string>();

  for (const r of rows) {
    const minutes = Math.max(0, Math.round(r.elapsedSec / 60));
    xp += xpForSession(r.elapsedSec, r.completed);
    totalMinutes += minutes;
    if (r.completed) totalSessions += 1;
    const key = dayKeyOf(r.endedAt, tz);
    dayKeys.add(key);
    const day = byDay.get(key);
    if (day) {
      day.minutes += minutes;
      day.sessions += 1;
    }
    const bucket = subjects[r.subject as SubjectKey];
    if (bucket) {
      bucket.minutes += minutes;
      bucket.sessions += 1;
    }
  }

  let bestStreak = 0;
  for (const key of [...dayKeys].sort()) {
    const current = (streakByDay.get(prevDayKey(key)) ?? 0) + 1;
    streakByDay.set(key, current);
    bestStreak = Math.max(bestStreak, current);
  }
  const todayKey = dayKeyOf(now, tz);
  const streak =
    streakByDay.get(todayKey) ?? streakByDay.get(prevDayKey(todayKey)) ?? 0;
  const today = byDay.get(todayKey);

  const unlockedMap = new Map(unlocked.map((u) => [u.key, u.unlockedAt]));
  const recent: SessionDto[] = [...rows]
    .reverse()
    .slice(0, 12)
    .map((r) => ({
      id: r.id,
      subject: r.subject as SubjectKey,
      durationMin: r.durationMin,
      elapsedSec: r.elapsedSec,
      completed: r.completed,
      startedAt: r.startedAt.toISOString(),
      endedAt: r.endedAt.toISOString(),
    }));

  return {
    xp,
    level: levelInfo(xp),
    totalSessions,
    totalMinutes,
    todayMinutes: today?.minutes ?? 0,
    todaySessions: today?.sessions ?? 0,
    streak,
    bestStreak,
    history,
    subjects,
    achievements: ACHIEVEMENTS.map((a) => ({
      ...a,
      unlockedAt: unlockedMap.get(a.key)?.toISOString() ?? null,
    })),
    recent,
    kibo,
  };
}

async function loadAll(tz: number) {
  const now = new Date();
  const [rows, unlocked, kiboRow] = await Promise.all([
    db.select().from(sessions).orderBy(sessions.endedAt),
    db.select().from(achievements),
    readKiboState(now),
  ]);
  const progress = buildProgress(rows, unlocked, toKiboStats(kiboRow, now), tz, now);
  return { now, rows, unlocked, kiboRow, progress };
}

export async function getProgress(tz: number): Promise<Progress> {
  const { progress } = await loadAll(tz);
  return progress;
}

export interface SessionOutcome {
  progress: Progress;
  unlockedKeys: string[];
  leveledUp: boolean;
}

/** Inserts a session, unlocks newly earned achievements and returns fresh progress. */
export async function recordSession(input: {
  subject: SubjectKey;
  durationMin: number;
  elapsedSec: number;
  completed: boolean;
  startedAt: Date;
  endedAt: Date;
  tz: number;
}): Promise<SessionOutcome> {
  const before = await db.select().from(sessions);
  const xpBefore = before.reduce((sum, r) => sum + xpForSession(r.elapsedSec, r.completed), 0);

  await db.insert(sessions).values({
    subject: input.subject,
    durationMin: input.durationMin,
    elapsedSec: Math.round(input.elapsedSec),
    completed: input.completed,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
  });

  const now = new Date();
  if (input.completed) {
    const kiboRow = await readKiboState(now);
    await writeKiboState(
      {
        energy: kiboRow.energy,
        happiness: clamp(kiboRow.happiness + 6),
        sleeping: kiboRow.sleeping,
        lastFedAt: kiboRow.lastFedAt,
        lastInteractionAt: now,
      },
      now
    );
  }

  const [rows, unlockedRows, freshKibo] = await Promise.all([
    db.select().from(sessions).orderBy(sessions.endedAt),
    db.select().from(achievements),
    readKiboState(now),
  ]);
  let progress = buildProgress(
    rows,
    unlockedRows,
    toKiboStats(freshKibo, now),
    input.tz,
    now
  );

  const achievementInput: AchievementInput = {
    totalSessions: progress.totalSessions,
    totalMinutes: progress.totalMinutes,
    streak: progress.streak,
    subjectsStudied: Object.values(progress.subjects).filter((s) => s.sessions > 0).length,
    maxSessionMin: Math.round(input.elapsedSec / 60),
    night: input.completed && localHour(input.endedAt, input.tz) >= 22,
    early: input.completed && localHour(input.endedAt, input.tz) < 8,
    level: progress.level.level,
  };
  const have = new Set(unlockedRows.map((u) => u.key));
  const unlockedKeys = evaluateAchievements(achievementInput).filter((k) => !have.has(k));

  if (unlockedKeys.length > 0) {
    const stamped = unlockedKeys.map((key) => ({ key, unlockedAt: now }));
    await db.insert(achievements).values(stamped).onConflictDoNothing();
    progress = buildProgress(
      rows,
      [...unlockedRows, ...stamped],
      progress.kibo,
      input.tz,
      now
    );
  }

  return {
    progress,
    unlockedKeys,
    leveledUp: progress.level.level > levelInfo(xpBefore).level,
  };
}

export async function resetAllData() {
  await db.delete(sessions);
  await db.delete(achievements);
  await db.delete(kiboState);
  await db.insert(kiboState).values({ id: 1 });
}
