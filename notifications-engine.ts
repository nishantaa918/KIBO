import type { NotificationSettings } from "@/db/schema";

function parseMinutesFromHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function isWithinQuietHours(
  settings: NotificationSettings,
  now: Date = new Date()
): boolean {
  if (!settings.quietHoursEnabled) return false;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutesFromHHMM(settings.quietStart);
  const end = parseMinutesFromHHMM(settings.quietEnd);

  if (start === end) return false;
  if (start < end) {
    // Same-day window (e.g., 13:00 to 15:00)
    return currentMinutes >= start && currentMinutes < end;
  }
  // Overnight window (e.g., 22:00 to 08:00)
  return currentMinutes >= start || currentMinutes < end;
}

export function isCategoryAllowed(
  category: "study" | "mission" | "achievement" | "routine",
  settings: NotificationSettings
): boolean {
  switch (category) {
    case "study":
      return settings.studyRemindersEnabled;
    case "mission":
      return settings.missionRemindersEnabled;
    case "achievement":
      return settings.achievementNotificationsEnabled;
    case "routine":
      return settings.routineNotificationsEnabled;
    default:
      return false;
  }
}

export function isReminderTimeDue(
  reminderTime: string,
  now: Date = new Date()
): boolean {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = parseMinutesFromHHMM(reminderTime);
  return currentMinutes >= targetMinutes;
}
