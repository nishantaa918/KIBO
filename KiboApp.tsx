"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Compass,
  Flame,
  Gamepad2,
  Home,
  LayoutDashboard,
  Moon,
  Sparkles,
  Sun,
  Swords,
  Brain,
} from "lucide-react";
import type {
  EnvironmentState,
  NotificationSettings,
  StudyPreferences,
} from "@/db/schema";
import { sanctuaryAudio, type AmbienceMode } from "@/lib/kibo/ambience-audio";
import type { AchievementDefinition } from "@/lib/kibo/constants";
import type { StudyRecommendation } from "@/lib/kibo/learning-intelligence";
import { saveMemoryToLocalStorage } from "@/lib/kibo/local-memory";
import { xpRequiredForLevel } from "@/lib/kibo/personality";
import type { FullCompanionSnapshot } from "@/lib/kibo/server-service";
import type {
  ApiCall,
  BrainSnapshot,
  BrainTab,
  RecommendationView,
} from "@/lib/kibo2/types";
import { CareAndTimerBar } from "./CareAndTimerBar";
import { DialoguePanel } from "./DialoguePanel";
import { KiboRoom } from "./KiboRoom";
import { LearningDashboard } from "./LearningDashboard";
import { MemoryAndWorldPanel } from "./MemoryAndWorldPanel";
import { MiniGamesArcade } from "./MiniGamesArcade";
import { NotificationCenter } from "./NotificationCenter";
import { StudyStudio } from "./StudyStudio";
import { DashboardHome } from "@/components/kibo2/DashboardHome";
import { RevisionCenter } from "@/components/kibo2/RevisionCenter";
import { BossArena } from "@/components/kibo2/BossArena";
import { WardrobePanel } from "@/components/kibo2/WardrobePanel";

interface KiboAppProps {
  initialSnapshot: FullCompanionSnapshot;
  initialBrain: BrainSnapshot;
}

type ReactionKind = "pet" | "treat" | "play" | "celebrate";

const NAV_ITEMS: Array<{ id: BrainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "home", label: "Dashboard", icon: LayoutDashboard },
  { id: "sanctuary", label: "Sanctuary", icon: Home },
  { id: "study", label: "Study Studio", icon: BookOpen },
  { id: "revision", label: "Revision", icon: Brain },
  { id: "battles", label: "Boss Battles", icon: Swords },
  { id: "intelligence", label: "Insights", icon: BarChart3 },
  { id: "arcade", label: "Arcade", icon: Gamepad2 },
  { id: "world", label: "Memory & World", icon: Compass },
];

export function KiboApp({ initialSnapshot, initialBrain }: KiboAppProps) {
  const [snapshot, setSnapshot] = useState<FullCompanionSnapshot>(initialSnapshot);
  const [brain, setBrain] = useState<BrainSnapshot>(initialBrain);
  const [activeTab, setActiveTab] = useState<BrainTab>("home");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [claimingMissionId, setClaimingMissionId] = useState<number | null>(null);
  const [isStudying, setIsStudying] = useState(false);
  const [reaction, setReaction] = useState<ReactionKind | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [studyPrefill, setStudyPrefill] = useState<{
    subjectId: number | null;
    goalId: number | null;
    durationMinutes: number;
  } | null>(null);

  const triggerReaction = useCallback((kind: ReactionKind) => {
    setReaction(kind);
    setTimeout(() => setReaction(null), 950);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const refreshBrain = useCallback(async () => {
    try {
      const res = await fetch("/api/brain");
      if (res.ok) {
        const data = (await res.json()) as { brain: BrainSnapshot };
        setBrain(data.brain);
      }
    } catch {
      // Keep the last good brain snapshot when offline.
    }
  }, []);

  const notifyAchievements = useCallback(
    (unlocked: AchievementDefinition[], quietActive: boolean) => {
      if (!unlocked || unlocked.length === 0) return;
      const names = unlocked.map((a) => a.title).join(", ");
      showToast(`Achievement unlocked: ${names}!`);
      triggerReaction("celebrate");
      // Unlocks can open locations or accessories, so refresh the world view too.
      void refreshBrain();

      if (
        !quietActive &&
        snapshot.profile.notificationSettings.desktopEnabled &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification("KIBO Achievement Unlocked", { body: names });
      }
    },
    [showToast, triggerReaction, refreshBrain, snapshot.profile.notificationSettings.desktopEnabled]
  );

  /** Single entry point for KIBO 2.0 API calls; keeps companion and brain state in sync. */
  const api = useCallback<ApiCall>(
    async <T = unknown,>(
      path: string,
      options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {}
    ): Promise<T> => {
      const res = await fetch(path, {
        method: options.method ?? "GET",
        headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.");
      }
      if (data.brain) setBrain(data.brain as BrainSnapshot);
      if (data.snapshot) setSnapshot(data.snapshot as FullCompanionSnapshot);
      const unlocked = data.newlyUnlockedAchievements as AchievementDefinition[] | undefined;
      if (unlocked && unlocked.length > 0) {
        const quiet = (data.snapshot as { quietHoursActive?: boolean } | undefined)?.quietHoursActive ?? false;
        notifyAchievements(unlocked, quiet);
      }
      return data as T;
    },
    [notifyAchievements]
  );

  // Sync theme class on <html> and mirror memory to localStorage
  useEffect(() => {
    const isDark = snapshot.profile.theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    saveMemoryToLocalStorage(snapshot);
  }, [snapshot]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      sanctuaryAudio.stop();
    };
  }, []);

  const handleToggleTheme = async () => {
    const nextTheme = snapshot.profile.theme === "dark" ? "light" : "dark";
    const res = await fetch("/api/companion", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme }),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as FullCompanionSnapshot);
    }
  };

  const handleUpdateSettings = async (payload: {
    nickname?: string | null;
    petName?: string;
    studyPreferences?: Partial<StudyPreferences>;
    environmentState?: Partial<EnvironmentState>;
    notificationSettings?: Partial<NotificationSettings>;
  }) => {
    const res = await fetch("/api/companion", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as FullCompanionSnapshot);
    }
  };

  const handlePetInteract = async (payload: {
    action:
      | "pet"
      | "play"
      | "feed_treat"
      | "buy_treat"
      | "sleep"
      | "wake"
      | "water_plant"
      | "toggle_lamp"
      | "buy_decor"
      | "equip_decor"
      | "chat";
    treatId?: string;
    decorId?: string;
    chatTopic?: "chat_next_study" | "chat_weekly_review" | "chat_encourage" | "chat_room";
  }) => {
    setBusyAction(payload.action);
    try {
      const res = await fetch("/api/companion/interact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Action could not be completed.");
        return;
      }
      setSnapshot(data.snapshot);
      if (payload.action === "pet") triggerReaction("pet");
      if (payload.action === "play") triggerReaction("play");
      if (payload.action === "feed_treat") triggerReaction("treat");
      if (payload.action === "buy_decor") triggerReaction("celebrate");
      notifyAchievements(data.newlyUnlockedAchievements, data.snapshot.quietHoursActive);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCycleWeather = async () => {
    const order: Array<EnvironmentState["weather"]> = ["clear", "rain", "fireflies", "snow"];
    const current = snapshot.profile.environmentState.weather;
    const next = order[(order.indexOf(current) + 1) % order.length];
    await handleUpdateSettings({ environmentState: { weather: next } });
    showToast(`Sanctuary weather shifted to ${next}.`);
  };

  const handleCompleteStudySession = async (payload: {
    subjectId: number | null;
    subjectName: string;
    goalId: number | null;
    topic: string;
    notes: string;
    durationMinutes: number;
    focusRating: number;
    mode: "timer" | "manual";
  }) => {
    const res = await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to log session");
    }
    setSnapshot(data.snapshot);
    if (data.brain) setBrain(data.brain);
    triggerReaction("celebrate");
    showToast(`Session logged! +${data.pointsEarned} pts earned.`);
    notifyAchievements(data.newlyUnlockedAchievements, data.snapshot.quietHoursActive);
  };

  const handleClaimMission = async (missionId: number) => {
    setClaimingMissionId(missionId);
    try {
      const res = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to claim mission reward.");
        return;
      }
      setSnapshot(data.snapshot);
      triggerReaction("celebrate");
      showToast(`Daily mission claimed! +${data.pointsAwarded} pts.`);
      notifyAchievements(data.newlyUnlockedAchievements, data.snapshot.quietHoursActive);
    } finally {
      setClaimingMissionId(null);
    }
  };

  const handleStartGameToken = async (
    gameType: "memory" | "pattern" | "math" | "vocab",
    difficulty: "easy" | "medium" | "hard"
  ): Promise<string> => {
    const res = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "start", gameType, difficulty }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Could not start game");
    }
    return data.sessionToken;
  };

  const handleCompleteGame = async (payload: {
    sessionToken: string;
    gameType: "memory" | "pattern" | "math" | "vocab";
    difficulty: "easy" | "medium" | "hard";
    score: number;
    accuracy: number;
    durationSeconds: number;
  }) => {
    const res = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "complete", ...payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not save game score.");
      return { pointsEarned: 0 };
    }
    setSnapshot(data.snapshot);
    triggerReaction("celebrate");
    notifyAchievements(data.newlyUnlockedAchievements, data.snapshot.quietHoursActive);
    return { pointsEarned: data.pointsEarned as number };
  };

  const handleStartRecommendation = (rec: StudyRecommendation) => {
    setStudyPrefill({
      subjectId: rec.subjectId,
      goalId: rec.goalId,
      durationMinutes: rec.suggestedMinutes,
    });
    setActiveTab("study");
  };

  const handleBrainRecommendation = (rec: RecommendationView) => {
    if (rec.tab === "study" && rec.subjectName) {
      const subject = snapshot.subjects.find(
        (s) => s.name.toLowerCase() === rec.subjectName?.toLowerCase()
      );
      setStudyPrefill({
        subjectId: subject?.id ?? null,
        goalId: null,
        durationMinutes: snapshot.profile.studyPreferences.preferredDuration,
      });
    }
    setActiveTab(rec.tab);
  };

  const handleUpdateAmbience = (mode: AmbienceMode, volume: number) => {
    sanctuaryAudio.start(mode, volume);
    void handleUpdateSettings({
      environmentState: { ambience: mode, ambienceVolume: volume },
    });
  };

  const unreadNotifications = snapshot.notifications.filter((n) => !n.isRead).length;
  const xpNeeded = xpRequiredForLevel(snapshot.profile.level);
  const xpPct = Math.min(100, Math.round((snapshot.profile.xp / xpNeeded) * 100));
  const activeSubjectNames = snapshot.subjects.filter((s) => s.isActive).map((s) => s.name);
  const primaryRecommendation = brain.recommendations[0];

  return (
    <div className="min-h-screen bg-[var(--kibo-canvas)] text-[var(--kibo-ink)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--kibo-border)] bg-[var(--kibo-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold shadow-xs">
              K
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                  {snapshot.profile.petName}
                </h1>
                <span className="rounded-full bg-[var(--kibo-surface-alt)] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--kibo-muted)]">
                  Lv.{snapshot.profile.level}
                </span>
                <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  KIBO 2.0
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1 w-20 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="hidden sm:inline text-[11px] text-[var(--kibo-muted)] truncate">
                  {snapshot.profile.nickname
                    ? `Companion for ${snapshot.profile.nickname}`
                    : snapshot.personality.archetype.title}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-2.5 py-1 text-xs font-semibold" title="Current daily study streak">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              <span className="font-mono-tabular">{snapshot.profile.currentStreak}d</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-2.5 py-1 text-xs font-semibold" title="Spendable companion points">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span className="font-mono-tabular">{snapshot.profile.points} pts</span>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle theme"
              className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] p-2 text-[var(--kibo-ink)] transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              {snapshot.profile.theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications"
              className="relative cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] p-2 text-[var(--kibo-ink)] transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 font-mono-tabular text-[10px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2.5 sm:px-6" aria-label="Main navigation">
          {NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-[var(--kibo-muted)] hover:bg-[var(--kibo-surface-alt)] hover:text-[var(--kibo-ink)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                {tab.id === "revision" && brain.dueCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-amber-500 px-1.5 font-mono-tabular text-[10px] font-bold text-white">
                    {brain.dueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {activeTab === "home" && (
          <DashboardHome
            snapshot={snapshot}
            brain={brain}
            api={api}
            notify={showToast}
            onNavigate={(tab) => {
              if (primaryRecommendation && tab === primaryRecommendation.tab) {
                handleBrainRecommendation(primaryRecommendation);
              } else {
                setActiveTab(tab);
              }
            }}
            claimingMissionId={claimingMissionId}
            onClaimMission={(id) => void handleClaimMission(id)}
          />
        )}

        {activeTab === "sanctuary" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left / Centerpiece: Interactive Living Room + Dialogue + Care */}
            <div className="lg:col-span-7 space-y-4">
              <KiboRoom
                environment={snapshot.profile.environmentState}
                isSleeping={snapshot.profile.isSleeping}
                isStudying={isStudying}
                energy={snapshot.profile.energy}
                happiness={snapshot.profile.happiness}
                dominantTrait={snapshot.personality.dominantTrait}
                reaction={reaction}
                onPet={() => void handlePetInteract({ action: "pet" })}
                onToggleLamp={() => void handlePetInteract({ action: "toggle_lamp" })}
                onWaterPlant={() => void handlePetInteract({ action: "water_plant" })}
                onCycleWeather={() => void handleCycleWeather()}
                onToggleSleep={() =>
                  void handlePetInteract({
                    action: snapshot.profile.isSleeping ? "wake" : "sleep",
                  })
                }
                onInspectShelf={() => void handlePetInteract({ action: "chat", chatTopic: "chat_room" })}
                location={brain.world.currentLocation}
                scarfColor={brain.world.scarfColor}
                accessory={brain.world.equippedAccessory}
              />

              <DialoguePanel
                petName={snapshot.profile.petName}
                dialogue={snapshot.dialogue}
                personality={snapshot.personality}
                isLoading={busyAction === "chat"}
                onChatPrompt={(topic) => void handlePetInteract({ action: "chat", chatTopic: topic })}
              />

              <CareAndTimerBar
                points={snapshot.profile.points}
                energy={snapshot.profile.energy}
                happiness={snapshot.profile.happiness}
                isSleeping={snapshot.profile.isSleeping}
                treatInventory={snapshot.profile.treatInventory}
                busyAction={busyAction}
                onInteract={(p) => void handlePetInteract(p)}
              />
            </div>

            {/* Right Column */}
            <div className="lg:col-span-5 space-y-4">
              <WardrobePanel brain={brain} api={api} notify={showToast} />

              <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">Personality Snapshot</h2>
                    <p className="text-xs text-[var(--kibo-muted)]">{snapshot.personality.archetype.title}</p>
                  </div>
                  <button type="button" onClick={() => setActiveTab("world")} className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                    Memory &amp; World →
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-2 text-center">
                  {[
                    { k: "Cur", v: snapshot.personality.curiosity, c: "#4A5D8F" },
                    { k: "Ply", v: snapshot.personality.playfulness, c: "#D9822B" },
                    { k: "Dsc", v: snapshot.personality.discipline, c: "#3A7D5C" },
                    { k: "Cnf", v: snapshot.personality.confidence, c: "#7C5295" },
                    { k: "Frn", v: snapshot.personality.friendliness, c: "#C26D4A" },
                  ].map((d) => (
                    <div key={d.k} className="rounded-xl bg-[var(--kibo-surface-alt)] p-2">
                      <p className="text-[10px] font-semibold uppercase text-[var(--kibo-muted)]">{d.k}</p>
                      <p className="mt-0.5 font-mono-tabular text-sm font-bold" style={{ color: d.c }}>
                        {d.v}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 sm:p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-[var(--kibo-ink)] mb-1">Next recommended study</h2>
                {primaryRecommendation ? (
                  <>
                    <p className="text-xs font-semibold text-[var(--kibo-ink)]">{primaryRecommendation.title}</p>
                    <p className="mt-1 text-xs text-[var(--kibo-muted)]">{primaryRecommendation.reason}</p>
                    <button
                      type="button"
                      onClick={() => handleBrainRecommendation(primaryRecommendation)}
                      className="mt-3 cursor-pointer rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {primaryRecommendation.actionLabel}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[var(--kibo-muted)]">Recommendations appear once you start studying.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "study" && (
          <StudyStudio
            key={`${studyPrefill?.subjectId ?? "none"}-${studyPrefill?.goalId ?? "none"}-${studyPrefill?.durationMinutes ?? "def"}`}
            subjects={snapshot.subjects}
            goals={snapshot.goals}
            environment={snapshot.profile.environmentState}
            preferredDuration={snapshot.profile.studyPreferences.preferredDuration}
            prefill={studyPrefill}
            onStudyActiveChange={setIsStudying}
            onCompleteSession={handleCompleteStudySession}
            onUpdateAmbience={handleUpdateAmbience}
          />
        )}

        {activeTab === "revision" && (
          <RevisionCenter brain={brain} api={api} notify={showToast} subjectNames={activeSubjectNames} />
        )}

        {activeTab === "battles" && <BossArena brain={brain} api={api} notify={showToast} />}

        {activeTab === "intelligence" && (
          <LearningDashboard
            intelligence={snapshot.intelligence}
            subjects={snapshot.subjects}
            goals={snapshot.goals}
            sessions={snapshot.sessions}
            onStartRecommendation={handleStartRecommendation}
            onCreateGoal={async (payload) => {
              const res = await fetch("/api/goals", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const data = await res.json();
              if (res.ok) setSnapshot(data.snapshot);
            }}
            onUpdateGoal={async (payload) => {
              const res = await fetch("/api/goals", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const data = await res.json();
              if (res.ok) setSnapshot(data.snapshot);
            }}
            onDeleteGoal={async (id) => {
              const res = await fetch(`/api/goals?id=${id}`, { method: "DELETE" });
              const data = await res.json();
              if (res.ok) setSnapshot(data.snapshot);
            }}
            onClaimGoalBonus={async (goalId) => {
              const res = await fetch("/api/goals", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ intent: "claim_bonus", goalId }),
              });
              const data = await res.json();
              if (!res.ok) {
                showToast(data.error || "Could not claim goal bonus.");
                return;
              }
              setSnapshot(data.snapshot);
              triggerReaction("celebrate");
              showToast(`Goal milestone bonus claimed! +${data.pointsAwarded} pts.`);
              notifyAchievements(data.newlyUnlockedAchievements, data.snapshot.quietHoursActive);
            }}
          />
        )}

        {activeTab === "arcade" && (
          <MiniGamesArcade
            gameRecords={snapshot.gameRecords}
            onStartGameToken={handleStartGameToken}
            onCompleteGame={handleCompleteGame}
          />
        )}

        {activeTab === "world" && (
          <MemoryAndWorldPanel
            snapshot={snapshot}
            personality={snapshot.personality}
            onUpdateSettings={handleUpdateSettings}
            onCreateSubject={async (payload) => {
              const res = await fetch("/api/subjects", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const data = await res.json();
              if (res.ok) {
                setSnapshot(data.snapshot);
                void refreshBrain();
              }
            }}
            onDeleteSubject={async (id) => {
              const res = await fetch(`/api/subjects?id=${id}`, { method: "DELETE" });
              const data = await res.json();
              if (res.ok) setSnapshot(data.snapshot);
            }}
            onDecorAction={async (action, decorId) => {
              await handlePetInteract({ action, decorId });
            }}
            onTestReminder={async () => {
              const res = await fetch("/api/notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "test_reminder" }),
              });
              const data = await res.json();
              if (data.snapshot) setSnapshot(data.snapshot);
              if (data.suppressedByQuietHours) {
                return data.message as string;
              }
              return "Gentle reminder dispatched to Notification Center.";
            }}
          />
        )}
      </main>

      <NotificationCenter
        open={notificationsOpen}
        notifications={snapshot.notifications}
        quietHoursActive={snapshot.quietHoursActive}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={async (id) => {
          const res = await fetch("/api/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "mark_read", id }),
          });
          const data = await res.json();
          if (res.ok) setSnapshot(data.snapshot);
        }}
        onMarkAllRead={async () => {
          const res = await fetch("/api/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "mark_all_read" }),
          });
          const data = await res.json();
          if (res.ok) setSnapshot(data.snapshot);
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-40 max-w-sm rounded-2xl border border-emerald-500/40 bg-[var(--kibo-surface)] px-4 py-3 text-xs font-semibold text-[var(--kibo-ink)] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
