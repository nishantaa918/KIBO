"use client";

import React, { useState } from "react";
import {
  Cookie,
  Heart,
  Moon,
  ShoppingBag,
  Sparkles,
  Sun,
} from "lucide-react";
import { TREAT_CATALOG } from "@/lib/kibo/constants";

interface CareAndTimerBarProps {
  points: number;
  energy: number;
  happiness: number;
  isSleeping: boolean;
  treatInventory: Record<string, number>;
  busyAction: string | null;
  onInteract: (payload: {
    action: "pet" | "play" | "feed_treat" | "buy_treat" | "sleep" | "wake";
    treatId?: string;
  }) => void;
}

export function CareAndTimerBar({
  points,
  energy,
  happiness,
  isSleeping,
  treatInventory,
  busyAction,
  onInteract,
}: CareAndTimerBarProps) {
  const [pantryOpen, setPantryOpen] = useState(false);

  const totalTreats = Object.values(treatInventory ?? {}).reduce(
    (sum, n) => sum + (n || 0),
    0
  );

  return (
    <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 shadow-xs">
      {/* Meters */}
      <div className="grid grid-cols-2 gap-3 mb-3.5">
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <span className="text-[var(--kibo-muted)]">Energy</span>
            <span className="font-mono-tabular font-semibold text-[var(--kibo-ink)]">
              {energy}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${energy}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <span className="text-[var(--kibo-muted)]">Happiness</span>
            <span className="font-mono-tabular font-semibold text-[var(--kibo-ink)]">
              {happiness}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${happiness}%` }}
            />
          </div>
        </div>
      </div>

      {/* Primary Pet Care Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          disabled={!!busyAction}
          onClick={() => onInteract({ action: "pet" })}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--kibo-ink)] transition hover:border-rose-400/50 hover:bg-rose-500/10 disabled:opacity-50"
        >
          <Heart className="h-4 w-4 text-rose-500" />
          Pet KIBO
        </button>

        <button
          type="button"
          disabled={!!busyAction}
          onClick={() => onInteract({ action: "play" })}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--kibo-ink)] transition hover:border-amber-400/50 hover:bg-amber-500/10 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-amber-500" />
          Play Break
        </button>

        <button
          type="button"
          onClick={() => setPantryOpen((o) => !o)}
          className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            pantryOpen
              ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200"
              : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)] hover:border-amber-400/50"
          }`}
        >
          <Cookie className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          Treats ({totalTreats})
        </button>

        <button
          type="button"
          disabled={!!busyAction}
          onClick={() => onInteract({ action: isSleeping ? "wake" : "sleep" })}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--kibo-ink)] transition hover:border-indigo-400/50 hover:bg-indigo-500/10 disabled:opacity-50"
        >
          {isSleeping ? (
            <>
              <Sun className="h-4 w-4 text-amber-500" />
              Wake Up
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-indigo-500" />
              Sleep
            </>
          )}
        </button>
      </div>

      {/* Expandable Treat Pantry & Shop */}
      {pantryOpen && (
        <div className="mt-3.5 border-t border-[var(--kibo-border)] pt-3.5">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--kibo-muted)]">
              Treat Pantry & Bakery
            </span>
            <span className="font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
              Balance: {points} pts
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {TREAT_CATALOG.map((treat) => {
              const owned = treatInventory?.[treat.id] ?? 0;
              return (
                <div
                  key={treat.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
                        style={{ backgroundColor: treat.color }}
                      >
                        {treat.badge}
                      </span>
                      <p className="text-xs font-semibold text-[var(--kibo-ink)] truncate">
                        {treat.name}
                      </p>
                      <span className="font-mono-tabular text-[11px] text-[var(--kibo-muted)]">
                        ×{owned}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                      +{treat.energyBoost} Energy · +{treat.happinessBoost} Happy
                    </p>
                  </div>

                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={owned <= 0 || !!busyAction}
                      onClick={() =>
                        onInteract({ action: "feed_treat", treatId: treat.id })
                      }
                      className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Feed
                    </button>
                    <button
                      type="button"
                      disabled={points < treat.cost || !!busyAction}
                      onClick={() =>
                        onInteract({ action: "buy_treat", treatId: treat.id })
                      }
                      className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--kibo-ink)] transition hover:bg-[var(--kibo-surface-alt)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ShoppingBag className="h-3 w-3" />
                      {treat.cost}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
