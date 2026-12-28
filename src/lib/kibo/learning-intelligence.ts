import type { LearningGoal, StudySession, Subject } from "@/db/schema";
import { formatLocalDateKey } from "./constants";

export interface DailyStudyBucket {
  date: string;
  label: string;
  minutes: number;
  sessions: number;
}

export interface SubjectDistributionItem {
  subjectId: number | null;
  subjectName: string;
  color: string;
  minutes: number;
  sessions: number;
  percentage: number;
  weeklyTargetMinutes: number;
  lastStudiedDate: string | null;
  daysSinceLastStudied: number | null;
}

export interface NeglectedSubjectAlert {
  subjectId: number;
  subjectName: string;
  color: string;
  daysSinceLastStudied: number | null;
  reason: string;
  suggestedMinutes: number;
}

export interface StudyRecommendation {
  id: string;
  title: string;
  reason: string;
  subjectId: number | null;
  subjectName: string;
  goalId: number | null;
  suggestedMinutes: number;
  priority: "high" | "medium" | "low";
  kind: "neglected" | "goal" | "consistency" | "starter" | "explore";
}

export type ConsistencyTrend = "starting" | "improving" | "steady" | "dipping";

export interface LearningIntelligenceReport {
  totalSessions: number;
  totalMinutesAllTime: number;
  weeklyMinutes: number;
  previousWeekMinutes: number;
  weeklyDeltaMinutes: number;
  weeklySessions: number;
  averageSessionMinutes: number;
  averageFocusRating: number | null;
  activeDaysLast7: number;
  activeDaysPrev7: number;
  consistencyScore: number; // 0-100
  consistencyTrend: ConsistencyTrend;
  consistencyExplanation: string;
  daysSinceLastSession: number | null;
  dailyBuckets: DailyStudyBucket[];
  subjectDistribution: SubjectDistributionItem[];
  neglectedSubjects: NeglectedSubjectAlert[];
  goalSummary: {
    activeCount: number;
    completedCount: number;
    averageProgressPct: number;
  };
  recommendations: StudyRecommendation[];
}

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const [y1, m1, d1] = olderKey.split("-").map(Number);
  const [y2, m2, d2] = newerKey.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

export function computeLearningIntelligence(params: {
  sessions: StudySession[];
  subjects: Subject[];
  goals: LearningGoal[];
  preferredDuration?: number;
  now?: Date;
}): LearningIntelligenceReport {
  const now = params.now ?? new Date();
  const todayKey = formatLocalDateKey(now);
  const preferredDuration = params.preferredDuration ?? 25;
  const activeSubjects = params.subjects.filter((s) => s.isActive);

  // Build 7-day rolling window ending today
  const dailyBuckets: DailyStudyBucket[] = [];
  const last7Keys = new Set<string>();
  const prev7Keys = new Set<string>();

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = formatLocalDateKey(d);
    last7Keys.add(key);
    dailyBuckets.push({
      date: key,
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      minutes: 0,
      sessions: 0,
    });
  }

  for (let offset = 13; offset >= 7; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    prev7Keys.add(formatLocalDateKey(d));
  }

  const bucketMap = new Map(dailyBuckets.map((b) => [b.date, b]));
  const last7ActiveDays = new Set<string>();
  const prev7ActiveDays = new Set<string>();

  let totalMinutesAllTime = 0;
  let weeklyMinutes = 0;
  let previousWeekMinutes = 0;
  let weeklySessions = 0;
  let focusSum = 0;
  let latestSessionDateKey: string | null = null;

  const subjectStats = new Map<
    string,
    {
      subjectId: number | null;
      subjectName: string;
      color: string;
      minutes: number;
      sessions: number;
      weeklyTargetMinutes: number;
      lastStudiedDate: string | null;
    }
  >();

  // Seed map with user's active subjects so even 0-min subjects are tracked cleanly
  for (const subj of activeSubjects) {
    subjectStats.set(subj.name.toLowerCase(), {
      subjectId: subj.id,
      subjectName: subj.name,
      color: subj.color,
      minutes: 0,
      sessions: 0,
      weeklyTargetMinutes: subj.weeklyTargetMinutes,
      lastStudiedDate: null,
    });
  }

  for (const session of params.sessions) {
    const sessionDate = new Date(session.completedAt);
    const dateKey = formatLocalDateKey(sessionDate);
    totalMinutesAllTime += session.durationMinutes;
    focusSum += session.focusRating;

    if (!latestSessionDateKey || dateKey > latestSessionDateKey) {
      latestSessionDateKey = dateKey;
    }

    if (last7Keys.has(dateKey)) {
      weeklyMinutes += session.durationMinutes;
      weeklySessions += 1;
      last7ActiveDays.add(dateKey);
      const bucket = bucketMap.get(dateKey);
      if (bucket) {
        bucket.minutes += session.durationMinutes;
        bucket.sessions += 1;
      }
    } else if (prev7Keys.has(dateKey)) {
      previousWeekMinutes += session.durationMinutes;
      prev7ActiveDays.add(dateKey);
    }

    const mapKey = session.subjectName.toLowerCase();
    const existing = subjectStats.get(mapKey);
    if (existing) {
      existing.minutes += session.durationMinutes;
      existing.sessions += 1;
      if (!existing.lastStudiedDate || dateKey > existing.lastStudiedDate) {
        existing.lastStudiedDate = dateKey;
      }
    } else {
      subjectStats.set(mapKey, {
        subjectId: session.subjectId,
        subjectName: session.subjectName,
        color: "#64748B",
        minutes: session.durationMinutes,
        sessions: 1,
        weeklyTargetMinutes: 90,
        lastStudiedDate: dateKey,
      });
    }
  }

  const totalSessions = params.sessions.length;
  const averageSessionMinutes =
    totalSessions > 0 ? Math.round(totalMinutesAllTime / totalSessions) : 0;
  const averageFocusRating =
    totalSessions > 0 ? Number((focusSum / totalSessions).toFixed(1)) : null;

  const activeDaysLast7 = last7ActiveDays.size;
  const activeDaysPrev7 = prev7ActiveDays.size;
  const daysSinceLastSession = latestSessionDateKey
    ? daysBetweenDateKeys(latestSessionDateKey, todayKey)
    : null;

  // Consistency score: based on active days in last 7 days (target ~5 days/wk = 100%) + gentle steady bonus
  const consistencyScore =
    totalSessions === 0
      ? 0
      : Math.min(100, Math.round((activeDaysLast7 / 5) * 85 + (weeklySessions >= 3 ? 15 : weeklySessions * 5)));

  let consistencyTrend: ConsistencyTrend = "steady";
  let consistencyExplanation = "Maintaining a steady study rhythm this week.";

  if (totalSessions === 0) {
    consistencyTrend = "starting";
    consistencyExplanation =
      "No sessions recorded yet. Your first focus block will start building your consistency baseline.";
  } else if (activeDaysLast7 > activeDaysPrev7 || (weeklyMinutes > previousWeekMinutes * 1.15 && activeDaysLast7 >= 2)) {
    consistencyTrend = "improving";
    consistencyExplanation =
      activeDaysPrev7 === 0
        ? `Great momentum — ${activeDaysLast7} active study day${activeDaysLast7 === 1 ? "" : "s"} recorded this week.`
        : `Up from ${activeDaysPrev7} to ${activeDaysLast7} active study days compared to the prior week.`;
  } else if (activeDaysLast7 < activeDaysPrev7 && activeDaysPrev7 >= 2) {
    consistencyTrend = "dipping";
    consistencyExplanation = `Slightly quieter than last week (${activeDaysLast7} vs ${activeDaysPrev7} active days) — a short 15m session is plenty to reconnect.`;
  } else {
    consistencyTrend = "steady";
    consistencyExplanation = `${activeDaysLast7} active day${activeDaysLast7 === 1 ? "" : "s"} in the last 7 days (${weeklyMinutes} total minutes).`;
  }

  const subjectDistribution: SubjectDistributionItem[] = Array.from(
    subjectStats.values()
  )
    .map((entry) => ({
      ...entry,
      percentage:
        totalMinutesAllTime > 0
          ? Math.round((entry.minutes / totalMinutesAllTime) * 100)
          : 0,
      daysSinceLastStudied: entry.lastStudiedDate
        ? daysBetweenDateKeys(entry.lastStudiedDate, todayKey)
        : null,
    }))
    .sort((a, b) => b.minutes - a.minutes || a.subjectName.localeCompare(b.subjectName));

  // Neglected subjects detection
  const neglectedSubjects: NeglectedSubjectAlert[] = [];
  if (totalSessions > 0) {
    for (const item of subjectDistribution) {
      if (item.subjectId === null) continue;
      if (item.daysSinceLastStudied === null) {
        neglectedSubjects.push({
          subjectId: item.subjectId,
          subjectName: item.subjectName,
          color: item.color,
          daysSinceLastStudied: null,
          reason: `You haven't logged any ${item.subjectName} sessions yet.`,
          suggestedMinutes: Math.min(20, preferredDuration),
        });
      } else if (item.daysSinceLastStudied >= 4) {
        neglectedSubjects.push({
          subjectId: item.subjectId,
          subjectName: item.subjectName,
          color: item.color,
          daysSinceLastStudied: item.daysSinceLastStudied,
          reason: `Last studied ${item.daysSinceLastStudied} days ago — a quick refresh keeps recall sharp.`,
          suggestedMinutes: Math.min(25, preferredDuration),
        });
      }
    }
  }

  // Goal summary
  const activeGoals = params.goals.filter((g) => g.status === "active");
  const completedGoals = params.goals.filter((g) => g.status === "completed");
  const allRelevantGoals = [...activeGoals, ...completedGoals];
  const averageProgressPct =
    allRelevantGoals.length > 0
      ? Math.round(
          allRelevantGoals.reduce((acc, g) => {
            const pct = g.targetValue > 0 ? Math.min(100, (g.currentValue / g.targetValue) * 100) : 0;
            return acc + pct;
          }, 0) / allRelevantGoals.length
        )
      : 0;

  // Smart recommendations engine
  const recommendations: StudyRecommendation[] = [];

  if (totalSessions === 0 && activeSubjects.length > 0) {
    const starterSubject = activeSubjects[0];
    recommendations.push({
      id: "starter-first",
      title: `Begin with a ${Math.min(20, preferredDuration)}-minute ${starterSubject.name} session`,
      reason: "Establishes your learning baseline, earns your first achievement, and sparks KIBO's discipline.",
      subjectId: starterSubject.id,
      subjectName: starterSubject.name,
      goalId: activeGoals.find((g) => g.subjectId === starterSubject.id)?.id ?? null,
      suggestedMinutes: Math.min(20, preferredDuration),
      priority: "high",
      kind: "starter",
    });
  }

  if (neglectedSubjects.length > 0) {
    const topNeglected = neglectedSubjects[0];
    recommendations.push({
      id: `neglected-${topNeglected.subjectId}`,
      title: `Revisit ${topNeglected.subjectName} (${topNeglected.suggestedMinutes}m review)`,
      reason: topNeglected.reason,
      subjectId: topNeglected.subjectId,
      subjectName: topNeglected.subjectName,
      goalId: activeGoals.find((g) => g.subjectId === topNeglected.subjectId)?.id ?? null,
      suggestedMinutes: topNeglected.suggestedMinutes,
      priority: "high",
      kind: "neglected",
    });
  }

  if (activeGoals.length > 0) {
    // Pick goal closest to completion or earliest due date
    const sortedGoals = [...activeGoals].sort((a, b) => {
      const pctA = a.targetValue > 0 ? a.currentValue / a.targetValue : 0;
      const pctB = b.targetValue > 0 ? b.currentValue / b.targetValue : 0;
      return pctB - pctA;
    });
    const bestGoal = sortedGoals[0];
    const matchingSubject = activeSubjects.find((s) => s.id === bestGoal.subjectId) ?? activeSubjects[0];
    const remaining = Math.max(10, bestGoal.targetType === "minutes" ? Math.min(preferredDuration, bestGoal.targetValue - bestGoal.currentValue) : preferredDuration);

    recommendations.push({
      id: `goal-${bestGoal.id}`,
      title: `Advance goal: "${bestGoal.title}"`,
      reason: `Currently at ${bestGoal.currentValue}/${bestGoal.targetValue} ${bestGoal.targetType}. A focused block moves this milestone forward.`,
      subjectId: matchingSubject?.id ?? null,
      subjectName: matchingSubject?.name ?? "General Study",
      goalId: bestGoal.id,
      suggestedMinutes: Math.max(10, remaining),
      priority: neglectedSubjects.length === 0 ? "high" : "medium",
      kind: "goal",
    });
  }

  if (
    (consistencyTrend === "dipping" || (daysSinceLastSession !== null && daysSinceLastSession >= 2)) &&
    activeSubjects.length > 0
  ) {
    const pick = activeSubjects[0];
    recommendations.push({
      id: "gentle-restart",
      title: `Light 15-minute ${pick.name} warm-up`,
      reason: "Short, low-pressure sessions rebuild momentum effortlessly without burnout.",
      subjectId: pick.id,
      subjectName: pick.name,
      goalId: null,
      suggestedMinutes: 15,
      priority: "medium",
      kind: "consistency",
    });
  }

  // Fallback recommendation if list has < 2 entries
  if (recommendations.length < 2 && activeSubjects.length > 1) {
    const second = activeSubjects[1];
    recommendations.push({
      id: `explore-${second.id}`,
      title: `Explore ${second.name} for ${preferredDuration} minutes`,
      reason: "Alternating between varied topics improves long-term retention and raises KIBO's Curiosity.",
      subjectId: second.id,
      subjectName: second.name,
      goalId: activeGoals.find((g) => g.subjectId === second.id)?.id ?? null,
      suggestedMinutes: preferredDuration,
      priority: "low",
      kind: "explore",
    });
  }

  return {
    totalSessions,
    totalMinutesAllTime,
    weeklyMinutes,
    previousWeekMinutes,
    weeklyDeltaMinutes: weeklyMinutes - previousWeekMinutes,
    weeklySessions,
    averageSessionMinutes,
    averageFocusRating,
    activeDaysLast7,
    activeDaysPrev7,
    consistencyScore,
    consistencyTrend,
    consistencyExplanation,
    daysSinceLastSession,
    dailyBuckets,
    subjectDistribution,
    neglectedSubjects,
    goalSummary: {
      activeCount: activeGoals.length,
      completedCount: completedGoals.length,
      averageProgressPct,
    },
    recommendations: recommendations.slice(0, 3),
  };
}
