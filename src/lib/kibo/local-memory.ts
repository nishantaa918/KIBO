import type { FullCompanionSnapshot } from "./server-service";

const STORAGE_KEY = "kibo_memory_v1";

export interface LocalKiboMemoryPayload {
  schemaVersion: number;
  syncedAt: string;
  nickname: string | null;
  petName: string;
  subjects: Array<{ name: string; color: string; weeklyTargetMinutes: number }>;
  studyPreferences: FullCompanionSnapshot["profile"]["studyPreferences"];
  goals: Array<{
    title: string;
    targetType: string;
    targetValue: number;
    currentValue: number;
    status: string;
  }>;
  personality: FullCompanionSnapshot["personality"];
  milestones: string[];
  achievementCodes: string[];
  recentInteractions: Array<{ type: string; summary: string; createdAt: string }>;
}

export function buildExportableMemory(
  snapshot: FullCompanionSnapshot
): LocalKiboMemoryPayload {
  return {
    schemaVersion: 1,
    syncedAt: new Date().toISOString(),
    nickname: snapshot.profile.nickname,
    petName: snapshot.profile.petName,
    subjects: snapshot.subjects
      .filter((s) => s.isActive)
      .map((s) => ({
        name: s.name,
        color: s.color,
        weeklyTargetMinutes: s.weeklyTargetMinutes,
      })),
    studyPreferences: snapshot.profile.studyPreferences,
    goals: snapshot.goals.map((g) => ({
      title: g.title,
      targetType: g.targetType,
      targetValue: g.targetValue,
      currentValue: g.currentValue,
      status: g.status,
    })),
    personality: snapshot.personality,
    milestones: snapshot.interactions
      .filter((i) => i.type === "milestone")
      .map((i) => i.summary),
    achievementCodes: snapshot.achievements.map((a) => a.code),
    recentInteractions: snapshot.interactions.slice(0, 15).map((i) => ({
      type: i.type,
      summary: i.summary,
      createdAt: new Date(i.createdAt).toISOString(),
    })),
  };
}

export function saveMemoryToLocalStorage(snapshot: FullCompanionSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    const payload = buildExportableMemory(snapshot);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Graceful no-op if storage quota exceeded or disabled
  }
}

export function readMemoryFromLocalStorage(): LocalKiboMemoryPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalKiboMemoryPayload;
  } catch {
    return null;
  }
}
