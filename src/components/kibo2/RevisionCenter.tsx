"use client";

import React, { useMemo, useState } from "react";
import { CalendarClock, Lightbulb, Plus, Trash2 } from "lucide-react";
import { SELF_RATING_LABELS } from "@/lib/kibo2/study-brain";
import type {
  ApiCall,
  BrainSnapshot,
  ReviewOutcomeView,
  TopicView,
} from "@/lib/kibo2/types";

interface RevisionCenterProps {
  brain: BrainSnapshot;
  api: ApiCall;
  notify: (message: string) => void;
  subjectNames: string[];
}

const OUTCOMES: Array<{ id: ReviewOutcomeView; label: string; tone: string }> = [
  { id: "again", label: "Forgot", tone: "hover:bg-rose-500/10 hover:border-rose-400/60" },
  { id: "hard", label: "Hard", tone: "hover:bg-amber-500/10 hover:border-amber-400/60" },
  { id: "good", label: "Recalled", tone: "hover:bg-emerald-500/10 hover:border-emerald-400/60" },
  { id: "easy", label: "Easy", tone: "hover:bg-indigo-500/10 hover:border-indigo-400/60" },
];

function formatDue(iso: string | null): string {
  if (!iso) return "Not scheduled yet";
  const due = new Date(iso);
  const now = new Date();
  const diffDays = Math.round((due.getTime() - now.getTime()) / 86_400_000);
  if (diffDays <= 0) return "Due now";
  if (diffDays === 1) return "Due tomorrow";
  return `Due in ${diffDays} days`;
}

function StatusChip({ status }: { status: TopicView["status"] }) {
  const map: Record<TopicView["status"], string> = {
    new: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
    learning: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    practiced: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    mastered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${map[status]}`}>
      {status}
    </span>
  );
}

export function RevisionCenter({ brain, api, notify, subjectNames }: RevisionCenterProps) {
  const [newSubject, setNewSubject] = useState(subjectNames[0] ?? "");
  const [newName, setNewName] = useState("");
  const [busyTopic, setBusyTopic] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  const visibleTopics = useMemo(
    () =>
      brain.topics.filter((t) => (filter === "all" ? true : t.subjectName === filter)),
    [brain.topics, filter]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newSubject) return;
    setCreating(true);
    try {
      await api("/api/brain/topics", {
        method: "POST",
        body: { subjectName: newSubject, name: newName.trim() },
      });
      setNewName("");
      notify(`Added "${newName.trim()}" to your learning memory.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not add topic.");
    } finally {
      setCreating(false);
    }
  };

  const handleReview = async (topicId: number, topicName: string, outcome: ReviewOutcomeView) => {
    setBusyTopic(topicId);
    try {
      const data = await api<{ brain: BrainSnapshot }>("/api/brain/review", {
        method: "POST",
        body: { topicId, outcome },
      });
      const updated = data.brain.topics.find((t) => t.id === topicId);
      notify(
        updated?.nextReviewAt
          ? `Recorded. ${formatDue(updated.nextReviewAt)} for "${topicName}".`
          : `Recorded for "${topicName}".`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not record revision.");
    } finally {
      setBusyTopic(null);
    }
  };

  const handleRate = async (topic: TopicView, rating: number) => {
    try {
      await api("/api/brain/topics", {
        method: "PATCH",
        body: { id: topic.id, selfRating: rating === topic.selfRating ? 0 : rating },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save understanding.");
    }
  };

  const handleDelete = async (topic: TopicView) => {
    if (!window.confirm(`Remove "${topic.name}" from your learning memory?`)) return;
    try {
      await api(`/api/brain/topics?id=${topic.id}`, { method: "DELETE" });
      notify(`Removed "${topic.name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not remove topic.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-5">
        {/* Revision queue */}
        <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">Revision Queue</h2>
            </div>
            <span className="font-mono-tabular text-xs text-[var(--kibo-muted)]">
              {brain.dueCount} due · {brain.overdueCount} overdue
            </span>
          </div>
          {brain.reviewQueue.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-5 text-center text-xs text-[var(--kibo-muted)]">
              Nothing is due right now. KIBO will surface topics here at the moment they are ready to be recalled.
            </p>
          ) : (
            <ul className="space-y-2">
              {brain.reviewQueue.slice(0, 8).map((item) => (
                <li
                  key={item.topicId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--kibo-ink)] truncate">{item.name}</p>
                    <p className="text-[11px] text-[var(--kibo-muted)]">
                      {item.subjectName} · {item.overdueDays > 0 ? `${item.overdueDays}d overdue` : "due today"} · mastery {item.effectiveMastery}%
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTCOMES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        disabled={busyTopic === item.topicId}
                        onClick={() => handleReview(item.topicId, item.name, o.id)}
                        className={`cursor-pointer rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--kibo-ink)] transition ${o.tone} disabled:opacity-50`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Topic memory */}
        <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">Topic Memory</h2>
              <p className="text-xs text-[var(--kibo-muted)]">
                Topics appear automatically when you name them in Study Studio. Rate how confident you feel and record recall honestly.
              </p>
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--kibo-ink)]"
            >
              <option value="all">All subjects</option>
              {subjectNames.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleCreate} className="mb-4 flex flex-wrap gap-2">
            <select
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs text-[var(--kibo-ink)]"
            >
              {subjectNames.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={120}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Add a topic, e.g. Chain rule"
              className="min-w-[180px] flex-1 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-xs text-[var(--kibo-ink)] placeholder:text-[var(--kibo-muted)]/60"
            />
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add topic
            </button>
          </form>

          {visibleTopics.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-6 text-center text-xs text-[var(--kibo-muted)]">
              No topics yet. Log a study session with a topic name, or add one above.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleTopics.map((topic) => (
                <article
                  key={topic.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--kibo-ink)] truncate">{topic.name}</p>
                      <p className="text-[11px] text-[var(--kibo-muted)]">{topic.subjectName}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusChip status={topic.status} />
                      <button
                        type="button"
                        onClick={() => handleDelete(topic)}
                        aria-label={`Remove ${topic.name}`}
                        className="cursor-pointer rounded-lg p-1 text-[var(--kibo-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-[var(--kibo-muted)] mb-1">
                      <span>Mastery</span>
                      <span className="font-mono-tabular font-semibold text-[var(--kibo-ink)]">
                        {topic.effectiveMastery}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${topic.effectiveMastery}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--kibo-muted)]">
                    <span>{formatDue(topic.nextReviewAt)}</span>
                    <span className="font-mono-tabular">
                      {topic.repetitions} reps · {topic.lapses} lapses
                    </span>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-[var(--kibo-muted)] mb-1">
                      My understanding
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {[1, 2, 3, 4, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => handleRate(topic, r)}
                          title={SELF_RATING_LABELS[r]}
                          className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                            topic.selfRating === r
                              ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200"
                              : "border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-muted)] hover:text-[var(--kibo-ink)]"
                          }`}
                        >
                          {SELF_RATING_LABELS[r]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {OUTCOMES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        disabled={busyTopic === topic.id}
                        onClick={() => handleReview(topic.id, topic.name, o.id)}
                        className={`cursor-pointer rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--kibo-ink)] transition ${o.tone} disabled:opacity-50`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>

                  {topic.needsSimpler && topic.simplerExplanation && (
                    <div className="flex gap-2 rounded-lg bg-sky-500/10 p-2.5 text-[11px] text-sky-900 dark:text-sky-200">
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <p>
                        <span className="font-semibold">Simpler explanation: </span>
                        {topic.simplerExplanation}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Revision history */}
      <aside className="lg:col-span-4 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[var(--kibo-ink)] mb-1">Revision History</h2>
        <p className="text-xs text-[var(--kibo-muted)] mb-3">
          Every recall, study pass and battle answer is kept permanently.
        </p>
        {brain.reviewHistory.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-5 text-center text-xs text-[var(--kibo-muted)]">
            No history yet.
          </p>
        ) : (
          <ol className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {brain.reviewHistory.map((h) => (
              <li
                key={h.id}
                className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--kibo-ink)] truncate">{h.topicName}</span>
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold ${
                      h.masteryDelta >= 0
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-600 dark:text-rose-300"
                    }`}
                  >
                    {h.masteryDelta >= 0 ? "+" : ""}
                    {h.masteryDelta}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--kibo-muted)] capitalize">
                  {h.outcome} · {h.source} · {new Date(h.reviewedAt).toLocaleDateString()}
                </p>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
