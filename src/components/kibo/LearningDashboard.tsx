"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Gift,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { LearningGoal, StudySession, Subject } from "@/db/schema";
import type {
  LearningIntelligenceReport,
  StudyRecommendation,
} from "@/lib/kibo/learning-intelligence";

interface LearningDashboardProps {
  intelligence: LearningIntelligenceReport;
  subjects: Subject[];
  goals: LearningGoal[];
  sessions: StudySession[];
  onStartRecommendation: (rec: StudyRecommendation) => void;
  onCreateGoal: (payload: {
    title: string;
    subjectId: number | null;
    targetType: "minutes" | "sessions";
    targetValue: number;
    dueDate: string | null;
  }) => Promise<void>;
  onUpdateGoal: (payload: {
    id: number;
    currentValue?: number;
    status?: "active" | "completed" | "archived";
  }) => Promise<void>;
  onDeleteGoal: (id: number) => Promise<void>;
  onClaimGoalBonus: (goalId: number) => Promise<void>;
}

export function LearningDashboard({
  intelligence,
  subjects,
  goals,
  sessions,
  onStartRecommendation,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
  onClaimGoalBonus,
}: LearningDashboardProps) {
  const activeSubjects = subjects.filter((s) => s.isActive);
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [showGoalForm, setShowGoalForm] = useState(false);

  const [goalTitle, setGoalTitle] = useState("");
  const [goalSubjectId, setGoalSubjectId] = useState<number | null>(
    activeSubjects[0]?.id ?? null
  );
  const [goalTargetType, setGoalTargetType] = useState<"minutes" | "sessions">(
    "minutes"
  );
  const [goalTargetValue, setGoalTargetValue] = useState(90);
  const [goalDueDate, setGoalDueDate] = useState("");
  const [busyGoal, setBusyGoal] = useState(false);

  const maxBucketMinutes = Math.max(
    30,
    ...intelligence.dailyBuckets.map((b) => b.minutes)
  );

  const filteredSessions =
    subjectFilter === "all"
      ? sessions
      : sessions.filter(
          (s) => s.subjectName.toLowerCase() === subjectFilter.toLowerCase()
        );

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setBusyGoal(true);
    try {
      await onCreateGoal({
        title: goalTitle.trim(),
        subjectId: goalSubjectId,
        targetType: goalTargetType,
        targetValue: goalTargetValue,
        dueDate: goalDueDate || null,
      });
      setGoalTitle("");
      setGoalDueDate("");
      setShowGoalForm(false);
    } finally {
      setBusyGoal(false);
    }
  };

  const trendBadgeColors: Record<string, string> = {
    improving: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    steady: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    dipping: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    starting: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  };

  return (
    <div className="space-y-5">
      {/* Top Real-Data KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
          <p className="text-xs font-medium text-[var(--kibo-muted)]">
            Weekly Study Time
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--kibo-ink)]">
            {intelligence.weeklyMinutes}m
          </p>
          <p className="mt-1 text-xs text-[var(--kibo-muted)]">
            {intelligence.weeklySessions} session
            {intelligence.weeklySessions === 1 ? "" : "s"} ·{" "}
            {intelligence.weeklyDeltaMinutes >= 0 ? "+" : ""}
            {intelligence.weeklyDeltaMinutes}m vs last wk
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
          <p className="text-xs font-medium text-[var(--kibo-muted)]">
            Consistency Score
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className="font-mono-tabular text-2xl font-bold text-[var(--kibo-ink)]">
              {intelligence.consistencyScore}%
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                trendBadgeColors[intelligence.consistencyTrend]
              }`}
            >
              {intelligence.consistencyTrend}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--kibo-muted)]">
            {intelligence.activeDaysLast7}/7 active days this week
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
          <p className="text-xs font-medium text-[var(--kibo-muted)]">
            Recorded Sessions
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--kibo-ink)]">
            {intelligence.totalSessions}
          </p>
          <p className="mt-1 text-xs text-[var(--kibo-muted)]">
            Avg{" "}
            {intelligence.averageSessionMinutes > 0
              ? `${intelligence.averageSessionMinutes}m`
              : "—"}{" "}
            · Focus{" "}
            {intelligence.averageFocusRating !== null
              ? `${intelligence.averageFocusRating}/5`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
          <p className="text-xs font-medium text-[var(--kibo-muted)]">
            Goal Completion
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--kibo-ink)]">
            {intelligence.goalSummary.completedCount}/
            {intelligence.goalSummary.completedCount +
              intelligence.goalSummary.activeCount}
          </p>
          <p className="mt-1 text-xs text-[var(--kibo-muted)]">
            {intelligence.goalSummary.averageProgressPct}% avg milestone progress
          </p>
        </div>
      </div>

      {/* Weekly Chart + Smart Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Weekly Overview Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
                7-Day Study Overview
              </h3>
            </div>
            <span className="text-xs text-[var(--kibo-muted)]">
              Actual minutes recorded
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {intelligence.dailyBuckets.map((bucket) => {
              const barPct =
                bucket.minutes > 0
                  ? Math.max(10, Math.round((bucket.minutes / maxBucketMinutes) * 100))
                  : 4;
              return (
                <div
                  key={bucket.date}
                  className="flex flex-col items-center justify-end h-full gap-1.5"
                >
                  <span className="font-mono-tabular text-[11px] font-medium text-[var(--kibo-muted)]">
                    {bucket.minutes > 0 ? `${bucket.minutes}m` : ""}
                  </span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end rounded-lg bg-[var(--kibo-surface-alt)] p-0.5">
                    <div
                      className={`w-full rounded-md transition-all duration-500 ${
                        bucket.minutes > 0
                          ? "bg-emerald-600 dark:bg-emerald-500"
                          : "bg-black/8 dark:bg-white/10"
                      }`}
                      style={{ height: `${barPct}%` }}
                      title={`${bucket.date}: ${bucket.minutes}m (${bucket.sessions} sessions)`}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--kibo-ink)]">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--kibo-surface-alt)]/70 px-3.5 py-2.5 text-xs text-[var(--kibo-ink)]">
            <TrendingUp className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{intelligence.consistencyExplanation}</span>
          </div>
        </div>

        {/* Recommended Next Activities + Neglected Subjects */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
                Recommended Next Steps
              </h3>
            </div>

            <div className="space-y-2.5">
              {intelligence.recommendations.length === 0 ? (
                <p className="text-xs text-[var(--kibo-muted)]">
                  Add active subjects in KIBO Memory to receive tailored recommendations.
                </p>
              ) : (
                intelligence.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--kibo-ink)]">
                          {rec.title}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                          {rec.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartRecommendation(rec)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                      >
                        Start
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {intelligence.neglectedSubjects.length > 0 && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Quiet Subjects Detected
                </h3>
              </div>
              <div className="space-y-2">
                {intelligence.neglectedSubjects.slice(0, 2).map((item) => (
                  <div
                    key={item.subjectId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--kibo-ink)]">
                        {item.subjectName}
                      </span>
                      <p className="text-[11px] text-[var(--kibo-muted)] truncate">
                        {item.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onStartRecommendation({
                          id: `neg-${item.subjectId}`,
                          title: `Refresh ${item.subjectName}`,
                          reason: item.reason,
                          subjectId: item.subjectId,
                          subjectName: item.subjectName,
                          goalId: null,
                          suggestedMinutes: item.suggestedMinutes,
                          priority: "high",
                          kind: "neglected",
                        })
                      }
                      className="shrink-0 cursor-pointer rounded-lg border border-amber-500/40 bg-[var(--kibo-surface)] px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                    >
                      {item.suggestedMinutes}m
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subject Distribution + Learning Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-1">
            Subject Distribution
          </h3>
          <p className="text-xs text-[var(--kibo-muted)] mb-4">
            Share of total recorded study time across your subjects
          </p>

          <div className="space-y-3">
            {intelligence.subjectDistribution.map((subj) => (
              <div key={subj.subjectName}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: subj.color }}
                    />
                    <span className="font-semibold text-[var(--kibo-ink)]">
                      {subj.subjectName}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[var(--kibo-muted)]">
                    {subj.minutes}m ({subj.percentage}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--kibo-surface-alt)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(subj.minutes > 0 ? 5 : 0, subj.percentage)}%`,
                      backgroundColor: subj.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* User-Defined Learning Goals */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
                Personal Learning Goals
              </h3>
              <p className="text-xs text-[var(--kibo-muted)]">
                Complete goals via study sessions or manual milestones (+50 pts bonus)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGoalForm((s) => !s)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New Goal
            </button>
          </div>

          {showGoalForm && (
            <form
              onSubmit={handleAddGoal}
              className="mb-4 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal title (e.g., Master Calculus Ch. 4)"
                  className="rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-3 py-1.5 text-xs text-[var(--kibo-ink)]"
                />
                <select
                  value={goalSubjectId ?? ""}
                  onChange={(e) =>
                    setGoalSubjectId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-3 py-1.5 text-xs text-[var(--kibo-ink)]"
                >
                  <option value="">Any Subject</option>
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={goalTargetType}
                  onChange={(e) =>
                    setGoalTargetType(
                      e.target.value === "sessions" ? "sessions" : "minutes"
                    )
                  }
                  className="rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 text-xs text-[var(--kibo-ink)]"
                >
                  <option value="minutes">Target Minutes</option>
                  <option value="sessions">Target Sessions</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={goalTargetValue}
                  onChange={(e) =>
                    setGoalTargetValue(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--kibo-ink)]"
                />
                <input
                  type="date"
                  value={goalDueDate}
                  onChange={(e) => setGoalDueDate(e.target.value)}
                  className="rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 text-xs text-[var(--kibo-ink)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGoalForm(false)}
                  className="cursor-pointer rounded-lg px-3 py-1 text-xs text-[var(--kibo-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyGoal}
                  className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {busyGoal ? "Saving..." : "Save Goal"}
                </button>
              </div>
            </form>
          )}

          {goals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-6 text-center text-xs text-[var(--kibo-muted)]">
              No learning goals yet. Create a goal to track target minutes or sessions alongside KIBO.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {goals.map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (goal.currentValue / Math.max(1, goal.targetValue)) * 100
                  )
                );
                const subj = subjects.find((s) => s.id === goal.subjectId);
                return (
                  <div
                    key={goal.id}
                    className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/55 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          {goal.status === "completed" && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          )}
                          <span className="text-xs font-semibold text-[var(--kibo-ink)]">
                            {goal.title}
                          </span>
                          {subj && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: subj.color }}
                            >
                              {subj.name}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-[var(--kibo-muted)]">
                          {goal.currentValue}/{goal.targetValue} {goal.targetType}
                          {goal.dueDate ? ` · Due ${goal.dueDate}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {goal.status === "completed" && !goal.rewardClaimed ? (
                          <button
                            type="button"
                            onClick={() => onClaimGoalBonus(goal.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600"
                          >
                            <Gift className="h-3 w-3" />
                            +50 pts
                          </button>
                        ) : goal.status === "active" ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateGoal({ id: goal.id, status: "completed" })
                            }
                            className="cursor-pointer rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2 py-1 text-[11px] font-medium text-[var(--kibo-ink)] hover:bg-emerald-500/10"
                          >
                            Mark Done
                          </button>
                        ) : (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Completed
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(goal.id)}
                          aria-label="Delete goal"
                          className="cursor-pointer rounded-lg p-1 text-[var(--kibo-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          goal.status === "completed"
                            ? "bg-emerald-500"
                            : "bg-indigo-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Real Recorded Study Activity History */}
      <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Learning Activity History
            </h3>
            <p className="text-xs text-[var(--kibo-muted)]">
              Authentic chronological log of completed focus timers and recorded sessions
            </p>
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--kibo-ink)]"
          >
            <option value="all">All Subjects</option>
            {activeSubjects.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--kibo-border)] p-8 text-center">
            <p className="text-sm font-medium text-[var(--kibo-ink)]">
              No recorded study sessions yet
            </p>
            <p className="mt-1 text-xs text-[var(--kibo-muted)]">
              Start a focus timer or log an offline study session in Study Studio to populate your real timeline.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredSessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/45 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--kibo-ink)]">
                      {session.subjectName}
                    </span>
                    {session.topic && (
                      <span className="text-xs text-[var(--kibo-muted)] truncate">
                        · {session.topic}
                      </span>
                    )}
                    <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--kibo-muted)] dark:bg-white/10">
                      {session.mode}
                    </span>
                  </div>
                  {session.notes && (
                    <p className="mt-0.5 text-[11px] text-[var(--kibo-muted)]">
                      {session.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 font-mono-tabular text-xs shrink-0">
                  <span className="font-semibold text-[var(--kibo-ink)]">
                    {session.durationMinutes}m
                  </span>
                  <span className="text-[var(--kibo-muted)]">
                    Focus {session.focusRating}/5
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    +{session.pointsEarned} pts
                  </span>
                  <span className="text-[11px] text-[var(--kibo-muted)]">
                    {new Date(session.completedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
