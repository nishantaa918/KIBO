"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import type { EnvironmentState, LearningGoal, Subject } from "@/db/schema";
import type { AmbienceMode } from "@/lib/kibo/ambience-audio";

interface StudyStudioProps {
  subjects: Subject[];
  goals: LearningGoal[];
  environment: EnvironmentState;
  preferredDuration: number;
  prefill?: {
    subjectId: number | null;
    goalId: number | null;
    durationMinutes: number;
  } | null;
  onStudyActiveChange: (isStudying: boolean) => void;
  onCompleteSession: (payload: {
    subjectId: number | null;
    subjectName: string;
    goalId: number | null;
    topic: string;
    notes: string;
    durationMinutes: number;
    focusRating: number;
    mode: "timer" | "manual";
  }) => Promise<void>;
  onUpdateAmbience: (mode: AmbienceMode, volume: number) => void;
}

export function StudyStudio({
  subjects,
  goals,
  environment,
  preferredDuration,
  prefill,
  onStudyActiveChange,
  onCompleteSession,
  onUpdateAmbience,
}: StudyStudioProps) {
  const activeSubjects = subjects.filter((s) => s.isActive);
  const activeGoals = goals.filter((g) => g.status === "active");

  const initialDuration = prefill?.durationMinutes ?? preferredDuration ?? 25;
  const [mode, setMode] = useState<"timer" | "manual">("timer");
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(
    prefill?.subjectId ?? activeSubjects[0]?.id ?? null
  );
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(
    prefill?.goalId ?? null
  );
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [focusRating, setFocusRating] = useState(4);

  const [targetMinutes, setTargetMinutes] = useState(initialDuration);
  const [secondsLeft, setSecondsLeft] = useState(initialDuration * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [manualMinutes, setManualMinutes] = useState(20);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    onStudyActiveChange(isRunning);
  }, [isRunning, onStudyActiveChange]);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const selectedSubject =
    activeSubjects.find((s) => s.id === selectedSubjectId) ?? activeSubjects[0];

  const elapsedMinutes = Math.max(
    1,
    Math.round((targetMinutes * 60 - secondsLeft) / 60)
  );

  const handlePresetChange = (mins: number) => {
    setIsRunning(false);
    setTargetMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const handleSubmitSession = async (submitMode: "timer" | "manual") => {
    const mins =
      submitMode === "manual"
        ? manualMinutes
        : secondsLeft === 0
        ? targetMinutes
        : elapsedMinutes;

    setSubmitting(true);
    setFeedback(null);
    try {
      await onCompleteSession({
        subjectId: selectedSubject?.id ?? null,
        subjectName: selectedSubject?.name ?? "General Study",
        goalId: selectedGoalId,
        topic,
        notes,
        durationMinutes: Math.max(1, mins),
        focusRating,
        mode: submitMode,
      });
      setIsRunning(false);
      setSecondsLeft(targetMinutes * 60);
      setTopic("");
      setNotes("");
      setFeedback(
        `Recorded ${Math.max(1, mins)} minutes of ${
          selectedSubject?.name ?? "General Study"
        }!`
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Could not record study session."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const timerPct =
    targetMinutes > 0
      ? Math.round(
          ((targetMinutes * 60 - secondsLeft) / (targetMinutes * 60)) * 100
        )
      : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Main Studio Panel */}
      <div className="lg:col-span-8 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--kibo-ink)]">
                Study Studio
              </h2>
              <p className="text-xs text-[var(--kibo-muted)]">
                Every logged minute shapes KIBO&apos;s intelligence & personality
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode("timer")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 transition ${
                mode === "timer"
                  ? "bg-[var(--kibo-surface)] text-[var(--kibo-ink)] shadow-xs"
                  : "text-[var(--kibo-muted)]"
              }`}
            >
              Focus Timer
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRunning(false);
                setMode("manual");
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 transition ${
                mode === "manual"
                  ? "bg-[var(--kibo-surface)] text-[var(--kibo-ink)] shadow-xs"
                  : "text-[var(--kibo-muted)]"
              }`}
            >
              Log Session
            </button>
          </div>
        </div>

        {/* Subject & Goal selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div>
            <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
              Subject
            </label>
            <select
              value={selectedSubject?.id ?? ""}
              onChange={(e) =>
                setSelectedSubjectId(
                  e.target.value ? Number(e.target.value) : null
                )
              }
              className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--kibo-ink)] focus:border-emerald-500 focus:outline-none"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
              Link Learning Goal (optional)
            </label>
            <select
              value={selectedGoalId ?? ""}
              onChange={(e) =>
                setSelectedGoalId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--kibo-ink)] focus:border-emerald-500 focus:outline-none"
            >
              <option value="">No specific goal</option>
              {activeGoals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.currentValue}/{g.targetValue} {g.targetType})
                </option>
              ))}
            </select>
          </div>
        </div>

        {mode === "timer" ? (
          <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-5 text-center mb-5">
            {/* Presets */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
              {[5, 15, 25, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handlePresetChange(mins)}
                  className={`cursor-pointer rounded-full px-3 py-1 font-mono-tabular text-xs font-semibold transition ${
                    targetMinutes === mins
                      ? "bg-emerald-600 text-white"
                      : "border border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-muted)] hover:text-[var(--kibo-ink)]"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>

            <div className="font-mono-tabular text-5xl sm:text-6xl font-bold tracking-tight text-[var(--kibo-ink)]">
              {mm}:{ss}
            </div>

            <div className="mx-auto mt-4 h-2 max-w-sm overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${timerPct}%` }}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsRunning((r) => !r)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                {isRunning ? (
                  <>
                    <Pause className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    {secondsLeft === targetMinutes * 60 ? "Start Focus" : "Resume"}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setSecondsLeft(targetMinutes * 60);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-4 py-2.5 text-sm font-medium text-[var(--kibo-ink)] transition hover:bg-[var(--kibo-surface-alt)]"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitSession("timer")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
              >
                <Check className="h-4 w-4" />
                {submitting
                  ? "Saving..."
                  : secondsLeft === 0
                  ? `Claim ${targetMinutes}m Session`
                  : `Finish & Log (${elapsedMinutes}m)`}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-5 mb-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
                  Duration Studied (minutes)
                </label>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--kibo-muted)]" />
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={manualMinutes}
                    onChange={(e) =>
                      setManualMinutes(
                        Math.max(1, Math.min(240, Number(e.target.value) || 1))
                      )
                    }
                    className="w-28 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-3 py-2 font-mono-tabular text-sm font-semibold text-[var(--kibo-ink)]"
                  />
                  {[15, 25, 45].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setManualMinutes(m)}
                      className="cursor-pointer rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1.5 font-mono-tabular text-xs font-medium text-[var(--kibo-ink)] hover:bg-[var(--kibo-surface-alt)]"
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitSession("manual")}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {submitting ? "Recording..." : "Record Session"}
              </button>
            </div>
          </div>
        )}

        {/* Topic, Notes & Focus Quality */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
              Topic Covered (optional)
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Integration by parts, Recursion..."
              className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)] placeholder:text-[var(--kibo-muted)]/60 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
              Focus Quality ({focusRating}/5)
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setFocusRating(star)}
                  className={`flex-1 cursor-pointer rounded-xl border py-2 font-mono-tabular text-xs font-semibold transition ${
                    focusRating >= star
                      ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-muted)]"
                  }`}
                >
                  {star}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-xs font-medium text-[var(--kibo-muted)] mb-1.5">
            Reflection Notes (optional)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key takeaways or what to revisit next..."
            className="w-full rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm text-[var(--kibo-ink)] placeholder:text-[var(--kibo-muted)]/60 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {feedback && (
          <p className="mt-3 rounded-xl bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {feedback}
          </p>
        )}
      </div>

      {/* Side Panel: Background Ambience & Quick Tips */}
      <div className="lg:col-span-4 space-y-5">
        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
            <h3 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Sanctuary Ambience
            </h3>
          </div>
          <p className="text-xs text-[var(--kibo-muted)] mb-3.5">
            Procedural offline Web Audio soundscapes to anchor your focus.
          </p>

          <div className="grid grid-cols-2 gap-2 mb-4">
            {[
              { id: "off" as const, label: "Quiet" },
              { id: "rain" as const, label: "Soft Rain" },
              { id: "hearth" as const, label: "Warm Hearth" },
              { id: "chimes" as const, label: "Calm Chimes" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateAmbience(opt.id, environment.ambienceVolume)
                }
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  environment.ambience === opt.id
                    ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200"
                    : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <div className="flex justify-between text-xs text-[var(--kibo-muted)] mb-1">
              <span>Ambience Volume</span>
              <span className="font-mono-tabular">
                {Math.round(environment.ambienceVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={environment.ambienceVolume}
              onChange={(e) =>
                onUpdateAmbience(environment.ambience, Number(e.target.value))
              }
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-2">
            Study Companion Notes
          </h3>
          <ul className="space-y-2 text-xs text-[var(--kibo-muted)]">
            <li>• Sessions earn points & XP scaled by focus duration and quality.</li>
            <li>• Linking a Learning Goal automatically updates its milestone progress.</li>
            <li>• Exploring varied subjects nurtures KIBO&apos;s Curiosity alongside Discipline.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
