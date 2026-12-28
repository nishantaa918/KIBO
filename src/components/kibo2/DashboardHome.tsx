"use client";

import React from "react";
import {
  ArrowRight,
  Award,
  CalendarClock,
  Coffee,
  Flame,
  Sparkles,
  Star,
  Target,
  TrendingUp,
} from "lucide-react";
import { DailyMissionsPanel } from "@/components/kibo/DailyMissionsPanel";
import type { FullCompanionSnapshot } from "@/lib/kibo/server-service";
import type {
  ApiCall,
  BrainSnapshot,
  BrainTab,
  RecommendationView,
  ReviewOutcomeView,
} from "@/lib/kibo2/types";

interface DashboardHomeProps {
  snapshot: FullCompanionSnapshot;
  brain: BrainSnapshot;
  api: ApiCall;
  notify: (message: string) => void;
  onNavigate: (tab: BrainTab) => void;
  claimingMissionId: number | null;
  onClaimMission: (missionId: number) => void;
}

const TONE_STYLES: Record<BrainSnapshot["kiboStatus"]["tone"], string> = {
  rest: "bg-indigo-500/15 text-indigo-800 dark:text-indigo-200",
  hopeful: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  proud: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  curious: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  calm: "bg-slate-500/15 text-slate-800 dark:text-slate-200",
};

export function DashboardHome({
  snapshot,
  brain,
  api,
  notify,
  onNavigate,
  claimingMissionId,
  onClaimMission,
}: DashboardHomeProps) {
  const { profile, intelligence, achievements, dialogue } = snapshot;
  const name = profile.nickname ? profile.nickname : null;
  const greeting = name ? `Hello, ${name}` : "Welcome back";
  const maxBucket = Math.max(30, ...intelligence.dailyBuckets.map((b) => b.minutes));
  const topRecs: RecommendationView[] = brain.recommendations.slice(0, 3);

  const quickReview = async (topicId: number, name: string, outcome: ReviewOutcomeView) => {
    try {
      await api("/api/brain/review", { method: "POST", body: { topicId, outcome } });
      notify(`Recorded recall for "${name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not record revision.");
    }
  };

  return (
    <div className="space-y-5">
      {/* Greeting + KIBO status */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 sm:p-6 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--kibo-muted)]">
            {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[var(--kibo-ink)]">{greeting}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_STYLES[brain.kiboStatus.tone]}`}>
              <Sparkles className="h-3.5 w-3.5" />
              {profile.petName} · {brain.kiboStatus.mood}
            </span>
          </div>
          <p className="mt-3 text-sm text-[var(--kibo-ink)]">{brain.kiboStatus.line}</p>
          <p className="mt-2 text-xs italic text-[var(--kibo-muted)]">“{dialogue.text}”</p>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <StatTile icon={<Flame className="h-4 w-4 text-orange-500" />} label="Learning streak" value={`${profile.currentStreak} day${profile.currentStreak === 1 ? "" : "s"}`} hint={`Best ${profile.longestStreak}`} />
          <StatTile icon={<Star className="h-4 w-4 text-amber-500" />} label="Level" value={`Lv ${profile.level}`} hint={`${profile.points} points`} />
          <StatTile icon={<TrendingUp className="h-4 w-4 text-emerald-600" />} label="This week" value={`${intelligence.weeklyMinutes}m`} hint={`${intelligence.consistencyScore}% consistency`} />
          <StatTile icon={<CalendarClock className="h-4 w-4 text-indigo-600" />} label="Revisions" value={`${brain.dueCount} due`} hint={`${brain.overdueCount} overdue`} />
        </div>
      </section>

      {brain.suggestBreak && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-medium text-sky-900 dark:text-sky-100">
            <Coffee className="h-4 w-4" />
            You&apos;ve studied {brain.todayMinutes} minutes today. A short stretch will help things stick.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("sanctuary")}
            className="cursor-pointer rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            Take a break with KIBO
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Recommended next */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Target className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Recommended next</h3>
            </div>
            {topRecs.length === 0 ? (
              <p className="text-xs text-[var(--kibo-muted)]">Recommendations appear as you study.</p>
            ) : (
              <ul className="space-y-2.5">
                {topRecs.map((rec) => (
                  <li key={rec.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--kibo-ink)]">{rec.title}</p>
                      <p className="text-xs text-[var(--kibo-muted)]">{rec.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(rec.tab)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {rec.actionLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Today's missions (existing system, now driven by real revisions/battles) */}
          <DailyMissionsPanel
            todayMissions={snapshot.todayMissions}
            missionHistory={snapshot.missionHistory}
            claimingId={claimingMissionId}
            onClaimMission={onClaimMission}
          />

          {/* Weekly overview */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Weekly overview</h3>
              <span className="text-xs text-[var(--kibo-muted)]">{intelligence.activeDaysLast7}/7 active days</span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-36">
              {intelligence.dailyBuckets.map((b) => (
                <div key={b.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="font-mono-tabular text-[10px] text-[var(--kibo-muted)]">{b.minutes > 0 ? `${b.minutes}m` : ""}</span>
                  <div className="flex w-full max-w-[34px] flex-1 items-end rounded-lg bg-[var(--kibo-surface-alt)] p-0.5">
                    <div
                      className={`w-full rounded-md ${b.minutes > 0 ? "bg-emerald-600 dark:bg-emerald-500" : "bg-black/5 dark:bg-white/10"}`}
                      style={{ height: `${b.minutes > 0 ? Math.max(12, Math.round((b.minutes / maxBucket) * 100)) : 4}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--kibo-ink)]">{b.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Revision queue */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Revision queue</h3>
              <button type="button" onClick={() => onNavigate("revision")} className="cursor-pointer text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
                Open Revision Center →
              </button>
            </div>
            {brain.reviewQueue.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-4 text-center text-xs text-[var(--kibo-muted)]">
                All caught up. Nothing is due for revision.
              </p>
            ) : (
              <ul className="space-y-2">
                {brain.reviewQueue.slice(0, 4).map((item) => (
                  <li key={item.topicId} className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--kibo-ink)] truncate">{item.name}</p>
                        <p className="text-[11px] text-[var(--kibo-muted)]">{item.subjectName} · {item.overdueDays > 0 ? `${item.overdueDays}d overdue` : "due today"}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(["again", "hard", "good", "easy"] as ReviewOutcomeView[]).map((o) => (
                        <button
                          key={o}
                          type="button"
                          onClick={() => quickReview(item.topicId, item.name, o)}
                          className="cursor-pointer rounded-md border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2 py-0.5 text-[10px] font-semibold capitalize text-[var(--kibo-ink)] hover:bg-[var(--kibo-surface-alt)]"
                        >
                          {o === "again" ? "Forgot" : o === "good" ? "Recalled" : o}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Subject progress */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-3">Subject progress</h3>
            {brain.subjectProgress.length === 0 ? (
              <p className="text-xs text-[var(--kibo-muted)]">Add subjects in Memory &amp; World to track progress.</p>
            ) : (
              <div className="space-y-3">
                {brain.subjectProgress.map((s) => (
                  <div key={s.subjectName}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="flex items-center gap-2 font-semibold text-[var(--kibo-ink)]">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.subjectName}
                      </span>
                      <span className="font-mono-tabular text-[var(--kibo-muted)]">
                        {s.topicCount} topics · {s.averageMastery}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--kibo-surface-alt)]">
                      <div className="h-full rounded-full" style={{ width: `${s.averageMastery}%`, backgroundColor: s.color }} />
                    </div>
                    {s.battlesPlayed > 0 && (
                      <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                        Battles won {s.battlesWon}/{s.battlesPlayed}
                        {s.winRate !== null ? ` (${s.winRate}%)` : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent achievements */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Recent achievements</h3>
            </div>
            {achievements.length === 0 ? (
              <p className="text-xs text-[var(--kibo-muted)]">Your first achievement is one study session away.</p>
            ) : (
              <ul className="space-y-2">
                {achievements.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--kibo-ink)]">{a.title}</span>
                    <span className="text-[var(--kibo-muted)]">{new Date(a.unlockedAt).toLocaleDateString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Milestones */}
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-3">Learning milestones</h3>
            <ul className="space-y-2">
              {brain.milestones.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className={m.achieved ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-[var(--kibo-ink)]"}>
                    {m.achieved ? "✓ " : ""}
                    {m.title}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--kibo-muted)]">{m.detail}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function StatTile({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--kibo-muted)]">
        {icon}
        {label}
      </div>
      <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--kibo-ink)]">{value}</p>
      <p className="text-[11px] text-[var(--kibo-muted)]">{hint}</p>
    </div>
  );
}
