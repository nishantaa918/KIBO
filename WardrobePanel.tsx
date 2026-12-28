"use client";

import React from "react";
import { Lock, MapPin, Shirt } from "lucide-react";
import type { ApiCall, BrainSnapshot } from "@/lib/kibo2/types";

interface WardrobePanelProps {
  brain: BrainSnapshot;
  api: ApiCall;
  notify: (message: string) => void;
}

export function WardrobePanel({ brain, api, notify }: WardrobePanelProps) {
  const { world } = brain;
  const unlockedCount = world.locations.filter((l) => l.unlocked).length;

  const update = async (
    payload: { currentLocation?: string; equippedAccessory?: string | null; scarfColor?: string },
    message: string
  ) => {
    try {
      await api("/api/brain/world", { method: "PATCH", body: payload });
      notify(message);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not update KIBO's world.");
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Locations</h3>
          </div>
          <span className="font-mono-tabular text-xs text-[var(--kibo-muted)]">
            {unlockedCount}/{world.locations.length} unlocked
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {world.locations.map((loc) => {
            const active = world.currentLocation === loc.id;
            return (
              <button
                key={loc.id}
                type="button"
                disabled={!loc.unlocked || active}
                onClick={() => update({ currentLocation: loc.id }, `KIBO is now in the ${loc.name}.`)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition disabled:cursor-default ${
                  active
                    ? "border-emerald-500 bg-emerald-500/10"
                    : loc.unlocked
                    ? "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 hover:bg-[var(--kibo-surface-alt)]"
                    : "border-dashed border-[var(--kibo-border)] opacity-70"
                }`}
              >
                <span
                  className="h-9 w-9 shrink-0 rounded-lg border border-black/10"
                  style={{ background: `linear-gradient(135deg, ${loc.wall} 50%, ${loc.floor} 50%)` }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--kibo-ink)] flex items-center gap-1.5">
                    {loc.name}
                    {!loc.unlocked && <Lock className="h-3 w-3 text-[var(--kibo-muted)]" />}
                    {active && <span className="text-[10px] text-emerald-700 dark:text-emerald-300">Current</span>}
                  </p>
                  <p className="text-[11px] text-[var(--kibo-muted)]">
                    {loc.unlocked ? loc.description : `Locked: ${loc.unlockHint}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Shirt className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
          <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">Wardrobe</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {world.accessories.map((acc) => {
            const equipped = world.equippedAccessory === acc.id;
            return (
              <div
                key={acc.id}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                  acc.unlocked
                    ? "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50"
                    : "border-dashed border-[var(--kibo-border)] opacity-70"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--kibo-ink)] flex items-center gap-1.5">
                    {acc.name}
                    {!acc.unlocked && <Lock className="h-3 w-3 text-[var(--kibo-muted)]" />}
                  </p>
                  <p className="text-[11px] text-[var(--kibo-muted)]">
                    {acc.unlocked ? acc.description : acc.unlockHint}
                  </p>
                </div>
                {acc.unlocked && (
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        { equippedAccessory: equipped ? null : acc.id },
                        equipped ? `${acc.name} taken off.` : `${acc.name} equipped!`
                      )
                    }
                    className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      equipped
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-ink)] hover:bg-[var(--kibo-surface-alt)]"
                    }`}
                  >
                    {equipped ? "Wearing" : "Wear"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium text-[var(--kibo-muted)] mb-2">Scarf colour</p>
          <div className="flex flex-wrap gap-2">
            {world.scarfColors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Scarf colour ${c}`}
                onClick={() => update({ scarfColor: c }, "Scarf colour updated.")}
                className={`h-8 w-8 cursor-pointer rounded-full border-2 transition ${
                  world.scarfColor === c ? "border-[var(--kibo-ink)] scale-110" : "border-white/70"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
