"use client";

import React, { useState } from "react";
import {
  Award,
  BellRing,
  BookMarked,
  Check,
  Download,
  HeartHandshake,
  Home,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  Achievement,
  CompanionProfile,
  EnvironmentState,
  NotificationSettings,
  PetInteraction,
  StudyPreferences,
  Subject,
} from "@/db/schema";
import {
  ACHIEVEMENT_CATALOG,
  DECOR_CATALOG,
} from "@/lib/kibo/constants";
import { buildExportableMemory } from "@/lib/kibo/local-memory";
import type { PersonalityProfile } from "@/lib/kibo/personality";
import type { FullCompanionSnapshot } from "@/lib/kibo/server-service";

interface MemoryAndWorldPanelProps {
  snapshot: FullCompanionSnapshot;
  personality: PersonalityProfile;
  onUpdateSettings: (payload: {
    nickname?: string | null;
    petName?: string;
    studyPreferences?: Partial<StudyPreferences>;
    environmentState?: Partial<EnvironmentState>;
    notificationSettings?: Partial<NotificationSettings>;
  }) => Promise<void>;
  onCreateSubject: (payload: {
    name: string;
    color: string;
    weeklyTargetMinutes: number;
  }) => Promise<void>;
  onDeleteSubject: (id: number) => Promise<void>;
  onDecorAction: (
    action: "buy_decor" | "equip_decor",
    decorId: string
  ) => Promise<void>;
  onTestReminder: () => Promise<string | null>;
}

const SUBJECT_COLORS = [
  "#3A7D5C",
  "#4A5D8F",
  "#C26D4A",
  "#D9822B",
  "#7C5295",
  "#3E7B9E",
];

export function MemoryAndWorldPanel({
  snapshot,
  personality,
  onUpdateSettings,
  onCreateSubject,
  onDeleteSubject,
  onDecorAction,
  onTestReminder,
}: MemoryAndWorldPanelProps) {
  const { profile, subjects, achievements, interactions } = snapshot;

  const [subTab, setSubTab] = useState<
    "memory" | "personality" | "world" | "achievements" | "reminders"
  >("memory");

  const [nickname, setNickname] = useState(profile.nickname ?? "");
  const [petName, setPetName] = useState(profile.petName);
  const [studyPrefs, setStudyPrefs] = useState<StudyPreferences>(
    profile.studyPreferences
  );
  const [savingMem, setSavingMem] = useState(false);
  const [memToast, setMemToast] = useState<string | null>(null);

  // Subject form
  const [newSubjName, setNewSubjName] = useState("");
  const [newSubjColor, setNewSubjColor] = useState(SUBJECT_COLORS[0]);
  const [newSubjTarget, setNewSubjTarget] = useState(90);

  // Notification settings form
  const [notif, setNotif] = useState<NotificationSettings>(
    profile.notificationSettings
  );
  const [reminderTestMsg, setReminderTestMsg] = useState<string | null>(null);

  const unlockedAchMap = new Map(achievements.map((a) => [a.code, a]));
  const unlockedDecorSet = new Set(profile.unlockedDecor ?? ["cozy_rug"]);
  const equippedDecorSet = new Set(
    profile.environmentState.equippedDecor ?? ["cozy_rug"]
  );

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMem(true);
    setMemToast(null);
    try {
      await onUpdateSettings({
        nickname: nickname.trim() ? nickname.trim() : null,
        petName: petName.trim() || "Kibo",
        studyPreferences: studyPrefs,
      });
      setMemToast("KIBO memory & study preferences updated.");
    } finally {
      setSavingMem(false);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    await onCreateSubject({
      name: newSubjName.trim(),
      color: newSubjColor,
      weeklyTargetMinutes: newSubjTarget,
    });
    setNewSubjName("");
  };

  const handleExportMemory = () => {
    const payload = buildExportableMemory(snapshot);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kibo-memory-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveReminders = async (nextSettings: NotificationSettings) => {
    setNotif(nextSettings);
    await onUpdateSettings({ notificationSettings: nextSettings });
  };

  const handleRequestDesktopPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setReminderTestMsg("Browser desktop notifications are not supported on this device.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      await handleSaveReminders({ ...notif, desktopEnabled: true });
      setReminderTestMsg("Desktop notifications enabled gently!");
    } else {
      await handleSaveReminders({ ...notif, desktopEnabled: false });
      setReminderTestMsg("Desktop permission declined — using in-app Notification Center.");
    }
  };

  const milestones = interactions.filter((i) => i.type === "milestone");

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "memory" as const, label: "Memory & Subjects", icon: BookMarked },
          { id: "personality" as const, label: "Personality", icon: HeartHandshake },
          { id: "world" as const, label: "Room & Decor", icon: Home },
          { id: "achievements" as const, label: `Achievements (${achievements.length}/${ACHIEVEMENT_CATALOG.length})`, icon: Award },
          { id: "reminders" as const, label: "Reminders & Quiet Hours", icon: BellRing },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200"
                  : "border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-muted)] hover:text-[var(--kibo-ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* MEMORY & PREFERENCES */}
      {subTab === "memory" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveMemory}
            className="lg:col-span-6 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">
                  KIBO Persistent Memory
                </h2>
                <p className="text-xs text-[var(--kibo-muted)]">
                  Privacy-minimal profile stored locally & in PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportMemory}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--kibo-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--kibo-ink)] hover:bg-[var(--kibo-surface-alt)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Your Preferred Name / Nickname
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Optional (e.g., Alex)"
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Companion Name
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={petName}
                  onChange={(e) => setPetName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Preferred Focus Duration
                </label>
                <select
                  value={studyPrefs.preferredDuration}
                  onChange={(e) =>
                    setStudyPrefs({
                      ...studyPrefs,
                      preferredDuration: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)]"
                >
                  <option value={15}>15 minutes (Short Sprint)</option>
                  <option value={25}>25 minutes (Pomodoro)</option>
                  <option value={45}>45 minutes (Deep Work)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Study Style
                </label>
                <select
                  value={studyPrefs.studyStyle}
                  onChange={(e) =>
                    setStudyPrefs({
                      ...studyPrefs,
                      studyStyle: e.target.value as StudyPreferences["studyStyle"],
                    })
                  }
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)]"
                >
                  <option value="balanced">Balanced Rhythm</option>
                  <option value="deep_focus">Deep Focus Blocks</option>
                  <option value="short_sprints">Short Frequent Sprints</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Preferred Time of Day
                </label>
                <select
                  value={studyPrefs.preferredTimeOfDay}
                  onChange={(e) =>
                    setStudyPrefs({
                      ...studyPrefs,
                      preferredTimeOfDay: e.target
                        .value as StudyPreferences["preferredTimeOfDay"],
                    })
                  }
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)]"
                >
                  <option value="flexible">Flexible</option>
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                  Daily Target (minutes)
                </label>
                <input
                  type="number"
                  min={10}
                  max={360}
                  value={studyPrefs.dailyTargetMinutes}
                  onChange={(e) =>
                    setStudyPrefs({
                      ...studyPrefs,
                      dailyTargetMinutes: Math.max(10, Number(e.target.value) || 30),
                    })
                  }
                  className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 font-mono-tabular text-sm text-[var(--kibo-ink)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {memToast ? (
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {memToast}
                </span>
              ) : (
                <span className="text-[11px] text-[var(--kibo-muted)]">
                  Synced automatically across localStorage & database
                </span>
              )}
              <button
                type="submit"
                disabled={savingMem}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {savingMem ? "Saving..." : "Save Memory"}
              </button>
            </div>
          </form>

          {/* Subjects & Milestones */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-3">
                Tracked Subjects ({subjects.length})
              </h3>

              <form onSubmit={handleAddSubject} className="flex flex-wrap gap-2 mb-3.5">
                <input
                  type="text"
                  value={newSubjName}
                  onChange={(e) => setNewSubjName(e.target.value)}
                  placeholder="Add subject (e.g., Physics)"
                  className="flex-1 min-w-[140px] rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-1.5 text-xs text-[var(--kibo-ink)]"
                />
                <input
                  type="number"
                  min={15}
                  max={600}
                  value={newSubjTarget}
                  onChange={(e) =>
                    setNewSubjTarget(Math.max(15, Number(e.target.value) || 60))
                  }
                  title="Weekly target minutes"
                  className="w-20 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--kibo-ink)]"
                />
                <select
                  value={newSubjColor}
                  onChange={(e) => setNewSubjColor(e.target.value)}
                  className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-2 py-1.5 text-xs text-[var(--kibo-ink)]"
                >
                  {SUBJECT_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              <div className="flex flex-wrap gap-2">
                {subjects.map((subj) => (
                  <span
                    key={subj.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-1 text-xs font-medium text-[var(--kibo-ink)]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: subj.color }}
                    />
                    {subj.name}
                    <span className="font-mono-tabular text-[11px] text-[var(--kibo-muted)]">
                      ({subj.weeklyTargetMinutes}m/wk)
                    </span>
                    {subjects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteSubject(subj.id)}
                        aria-label={`Remove ${subj.name}`}
                        className="cursor-pointer text-[var(--kibo-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-2.5">
                Remembered Milestones & Interaction Timeline
              </h3>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {(milestones.length > 0 ? interactions : interactions).slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--kibo-surface-alt)]/55 px-3 py-2 text-xs"
                  >
                    <span className="text-[var(--kibo-ink)]">{item.summary}</span>
                    <span className="shrink-0 font-mono-tabular text-[10px] text-[var(--kibo-muted)]">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EVOLVING PERSONALITY */}
      {subTab === "personality" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-6 shadow-xs">
            <span
              className="inline-block rounded-full px-3 py-1 text-xs font-semibold text-white"
              style={{ backgroundColor: personality.archetype.accentColor }}
            >
              Dominant Archetype
            </span>
            <h2 className="mt-3 text-xl font-bold text-[var(--kibo-ink)]">
              {personality.archetype.title}
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--kibo-muted)]">
              {personality.archetype.subtitle}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--kibo-ink)]">
              {personality.archetype.description}
            </p>

            <div className="mt-5 rounded-xl bg-[var(--kibo-surface-alt)] p-3.5 text-xs text-[var(--kibo-muted)]">
              KIBO&apos;s personality develops gradually through real study sessions, cognitive games, and gentle care—never punishing you if life pulls you away.
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Personality Dimensions
            </h3>
            {[
              {
                label: "Curiosity",
                value: personality.curiosity,
                color: "#4A5D8F",
                hint: "Grows from exploring varied subjects, asking KIBO questions, and pattern/vocab puzzles.",
              },
              {
                label: "Playfulness",
                value: personality.playfulness,
                color: "#D9822B",
                hint: "Grows from mini-games, playful breaks, and Starfruit Tarts.",
              },
              {
                label: "Discipline",
                value: personality.discipline,
                color: "#3A7D5C",
                hint: "Grows from completing focus blocks, daily missions, and steady study routines.",
              },
              {
                label: "Confidence",
                value: personality.confidence,
                color: "#7C5295",
                hint: "Grows from hard challenges, high-focus sessions, goals, and achievements.",
              },
              {
                label: "Friendliness",
                value: personality.friendliness,
                color: "#C26D4A",
                hint: "Grows from petting, watering the sanctuary plant, rest care, and treats.",
              },
            ].map((trait) => (
              <div key={trait.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-[var(--kibo-ink)]">
                    {trait.label}
                  </span>
                  <span className="font-mono-tabular font-semibold text-[var(--kibo-ink)]">
                    {trait.value}/100
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--kibo-surface-alt)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${trait.value}%`,
                      backgroundColor: trait.color,
                    }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                  {trait.hint}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ENVIRONMENT & DECOR STUDIO */}
      {subTab === "world" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Atmosphere & Seasonal Themes
            </h3>

            <div>
              <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
                Day / Night Cycle
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(["auto", "morning", "afternoon", "evening", "night"] as const).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          environmentState: { timeOverride: t },
                        })
                      }
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition ${
                        profile.environmentState.timeOverride === t
                          ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200"
                          : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)]"
                      }`}
                    >
                      {t}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
                Weather Outside Window
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(["clear", "rain", "fireflies", "snow"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ environmentState: { weather: w } })
                    }
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition ${
                      profile.environmentState.weather === w
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200"
                        : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)]"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
                Seasonal Theme
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["spring", "summer", "autumn", "winter"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ environmentState: { season: s } })
                    }
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                      profile.environmentState.season === s
                        ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                        : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)]"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
                  Sanctuary Decor Unlockables
                </h3>
                <p className="text-xs text-[var(--kibo-muted)]">
                  Unlock items with points and toggle them inside KIBO&apos;s room.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
                {profile.points} pts
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DECOR_CATALOG.map((item) => {
                const isUnlocked = unlockedDecorSet.has(item.id);
                const isEquipped = equippedDecorSet.has(item.id);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/55 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-[var(--kibo-ink)]">
                          {item.name}
                        </h4>
                        <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] uppercase text-[var(--kibo-muted)] dark:bg-white/10">
                          {item.slot}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        {item.personalityHint}
                      </span>
                      {isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => onDecorAction("equip_decor", item.id)}
                          className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
                            isEquipped
                              ? "bg-emerald-600 text-white"
                              : "border border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-ink)]"
                          }`}
                        >
                          {isEquipped ? "Placed" : "Place"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={profile.points < item.cost}
                          onClick={() => onDecorAction("buy_decor", item.id)}
                          className="cursor-pointer rounded-lg bg-amber-500 px-3 py-1 font-mono-tabular text-xs font-semibold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Unlock · {item.cost}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ACHIEVEMENTS GALLERY */}
      {subTab === "achievements" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ACHIEVEMENT_CATALOG.map((def) => {
            const unlocked = unlockedAchMap.get(def.code);
            return (
              <div
                key={def.code}
                className={`rounded-2xl border p-4 transition ${
                  unlocked
                    ? "border-emerald-500/45 bg-[var(--kibo-surface)] shadow-xs"
                    : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/40 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--kibo-muted)] dark:bg-white/10">
                    {def.category}
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
                    +{def.rewardPoints} pts
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
                  {def.title}
                </h3>
                <p className="mt-1 text-xs text-[var(--kibo-muted)]">
                  {def.description}
                </p>
                <p className="mt-3 text-[11px] font-semibold">
                  {unlocked ? (
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Unlocked {new Date(unlocked.unlockedAt).toLocaleDateString()}
                    </span>
                  ) : (
                    <span className="text-[var(--kibo-muted)]">Locked</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* NOTIFICATION & REMINDER ENGINE */}
      {subTab === "reminders" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Reminder Preferences
            </h3>
            <div className="space-y-2.5">
              {[
                {
                  key: "studyRemindersEnabled" as const,
                  label: "User-Defined Study Reminders",
                  desc: "Gentle daily nudge at your chosen study time.",
                },
                {
                  key: "missionRemindersEnabled" as const,
                  label: "Smart Daily Mission Reminders",
                  desc: "Afternoon check-in when daily missions remain open.",
                },
                {
                  key: "achievementNotificationsEnabled" as const,
                  label: "Achievement Notifications",
                  desc: "Celebrate milestone unlocks cleanly in-app.",
                },
                {
                  key: "routineNotificationsEnabled" as const,
                  label: "Routine & Sanctuary Check-ins",
                  desc: "Occasional calm routine prompts (rate-limited).",
                },
              ].map((row) => (
                <label
                  key={row.key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--kibo-ink)]">
                      {row.label}
                    </p>
                    <p className="text-[11px] text-[var(--kibo-muted)]">
                      {row.desc}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notif[row.key]}
                    onChange={(e) =>
                      handleSaveReminders({
                        ...notif,
                        [row.key]: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Schedule & Quiet Hours
            </h3>

            <div>
              <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1">
                Daily Study Reminder Time
              </label>
              <input
                type="time"
                value={notif.reminderTime}
                onChange={(e) =>
                  handleSaveReminders({ ...notif, reminderTime: e.target.value })
                }
                className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 font-mono-tabular text-sm text-[var(--kibo-ink)]"
              />
            </div>

            <div className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3.5 space-y-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-xs font-semibold text-[var(--kibo-ink)]">
                  Enable Quiet Hours
                </span>
                <input
                  type="checkbox"
                  checked={notif.quietHoursEnabled}
                  onChange={(e) =>
                    handleSaveReminders({
                      ...notif,
                      quietHoursEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--kibo-muted)] mb-1">
                    Quiet Start
                  </label>
                  <input
                    type="time"
                    value={notif.quietStart}
                    onChange={(e) =>
                      handleSaveReminders({ ...notif, quietStart: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--kibo-ink)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--kibo-muted)] mb-1">
                    Quiet End
                  </label>
                  <input
                    type="time"
                    value={notif.quietEnd}
                    onChange={(e) =>
                      handleSaveReminders({ ...notif, quietEnd: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--kibo-ink)]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRequestDesktopPermission}
                className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--kibo-ink)] hover:bg-black/5 dark:hover:bg-white/10"
              >
                {notif.desktopEnabled ? "Desktop Alerts On" : "Enable Desktop Alerts"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const msg = await onTestReminder();
                  setReminderTestMsg(msg);
                }}
                className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Test Gentle Check-in
              </button>
            </div>

            {reminderTestMsg && (
              <p className="text-xs text-[var(--kibo-muted)]">{reminderTestMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
