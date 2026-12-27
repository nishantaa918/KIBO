import type { LevelInfo } from "./types";

export const LEVEL_TITLES = [
  "Curious Pup",
  "Study Buddy",
  "Focused Friend",
  "Scholar Hound",
  "Focus Master",
  "Sage Shiba",
  "Legend of KIBO",
];

/** XP: one point per focused minute, plus a bonus for finishing a session. */
export function xpForSession(elapsedSec: number, completed: boolean): number {
  return Math.floor(Math.max(0, elapsedSec) / 60) + (completed ? 5 : 0);
}

/** Level n is reached at 60 * (n - 1)^2 XP. */
export function levelInfo(xp: number): LevelInfo {
  const safe = Math.max(0, xp);
  const level = Math.max(1, Math.floor(Math.sqrt(safe / 60)) + 1);
  const floor = 60 * (level - 1) ** 2;
  const ceiling = 60 * level ** 2;
  const needForNext = ceiling - floor;
  const intoLevel = safe - floor;
  return {
    level,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    xp: safe,
    intoLevel,
    needForNext,
    progress: Math.min(1, intoLevel / needForNext),
  };
}
