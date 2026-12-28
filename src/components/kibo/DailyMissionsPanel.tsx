"use client";

import React, { useState } from "react";
import { CheckCircle2, Gift, History, Target } from "lucide-react";
import type { DailyMission } from "@/db/schema";

interface DailyMissionsPanelProps {
  todayMissions: DailyMission[];
  missionHistory: Array<{ date: string; missions: DailyMission[] }>;
  claimingId: number | null;
  onClaimMission: (missionId: number) => void;
}

export function DailyMissionsPanel({
  todayMissions,
  missionHistory,
  claimingId,
  onClaimMission,
}: DailyMissionsPanelProps) {
  const [showHistory, setShowHistory] = useState(false);

  const completedCount = todayMissions.filter(
    (m) => m.status === "completed"
  ).length;

  return (
    <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 sm:p-5 shadow-xs">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Target className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Smart Daily Missions
            </h2>
            <p className="text-xs text-[var(--kibo-muted)]">
              {completedCount}/{todayMissions.length} completed today
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--kibo-border)] px-2.5 py-1 text-xs font-medium text-[var(--kibo-muted)] transition hover:bg-[var(--kibo-surface-alt)] hover:text-[var(--kibo-ink)]"
        >
          <History className="h-3.5 w-3.5" />
          {showHistory ? "Today" : "History"}
        </button>
      </div>

      {!showHistory ? (
        <div className="space-y-2.5">
          {todayMissions.map((mission) => {
            const pct = Math.min(
              100,
              Math.round(
                (mission.progressCount / Math.max(1, mission.targetCount)) * 100
              )
            );
            const isComplete = mission.status === "completed";

            return (
              <div
                key={mission.id}
                className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/55 p-3 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isComplete && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <h3 className="text-sm font-semibold text-[var(--kibo-ink)] truncate">
                        {mission.title}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--kibo-muted)]">
                      {mission.description}
                    </p>
                  </div>

                  {mission.rewardClaimed ? (
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Claimed
                    </span>
                  ) : isComplete ? (
                    <button
                      type="button"
                      disabled={claimingId === mission.id}
                      onClick={() => onClaimMission(mission.id)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-50"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      {claimingId === mission.id
                        ? "Claiming..."
                        : `Claim +${mission.rewardPoints}`}
                    </button>
                  ) : (
                    <span className="shrink-0 rounded-full bg-black/5 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[var(--kibo-muted)] dark:bg-white/10">
                      +{mission.rewardPoints} pts
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isComplete ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono-tabular text-[11px] font-medium text-[var(--kibo-muted)]">
                    {mission.progressCount}/{mission.targetCount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {missionHistory.length === 0 ? (
            <p className="text-xs text-[var(--kibo-muted)]">
              No mission history recorded yet.
            </p>
          ) : (
            missionHistory.map((day) => {
              const done = day.missions.filter(
                (m) => m.status === "completed"
              ).length;
              const pts = day.missions
                .filter((m) => m.rewardClaimed)
                .reduce((sum, m) => sum + m.rewardPoints, 0);
              return (
                <div
                  key={day.date}
                  className="rounded-xl border border-[var(--kibo-border)] p-3"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--kibo-ink)] mb-1.5">
                    <span className="font-mono-tabular">{day.date}</span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      {done}/{day.missions.length} done · +{pts} pts
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {day.missions.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between text-xs text-[var(--kibo-muted)]"
                      >
                        <span className="truncate">{m.title}</span>
                        <span className="ml-2 shrink-0">
                          {m.rewardClaimed
                            ? "Claimed"
                            : m.status === "completed"
                            ? "Ready"
                            : `${m.progressCount}/${m.targetCount}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
