"use client";

import React, { useEffect, useState } from "react";
import { Flame, Heart, Lightbulb, Shield, Swords, Trophy } from "lucide-react";
import type {
  ApiCall,
  BattleResultView,
  BattleSummaryView,
  BattleView,
  BrainSnapshot,
} from "@/lib/kibo2/types";

interface BossArenaProps {
  brain: BrainSnapshot;
  api: ApiCall;
  notify: (message: string) => void;
}

type BattleEnvelope = { battle: BattleView; result?: BattleResultView; brain?: BrainSnapshot };

export function BossArena({ brain, api, notify }: BossArenaProps) {
  const [subject, setSubject] = useState<string>(brain.battleableSubjects[0] ?? "");
  const [battle, setBattle] = useState<BattleView | null>(null);
  const [result, setResult] = useState<BattleResultView | null>(null);
  const [simplerText, setSimplerText] = useState<string | null>(null);
  const [usedSimpler, setUsedSimpler] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<BattleView | null>(null);

  const dueForSubject = brain.reviewQueue.filter((q) => q.subjectName === subject).length;

  // Restore an unfinished battle after a reload (state lives on the server).
  useEffect(() => {
    const open = brain.battles.find((b) => b.status === "active");
    if (!open) return;
    let cancelled = false;
    api<{ battle: BattleView }>(`/api/brain/battles/${open.id}`)
      .then((data) => {
        if (!cancelled && data.battle.status === "active") setBattle(data.battle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Runs once on mount: the server is the source of truth for open battles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startBattle = async (kind: "subject_boss" | "revision_drill") => {
    if (!subject) return;
    setBusy(true);
    setSelectedHistory(null);
    try {
      const data = await api<BattleEnvelope>("/api/brain/battles", {
        method: "POST",
        body: { subjectName: subject, kind },
      });
      setBattle(data.battle);
      setResult(null);
      setSimplerText(null);
      setUsedSimpler(false);
      notify(`${data.battle.bossName} appears! Difficulty ${data.battle.difficulty}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not start the battle.");
    } finally {
      setBusy(false);
    }
  };

  const answer = async (choice: number) => {
    if (!battle || busy) return;
    setBusy(true);
    try {
      const data = await api<BattleEnvelope>(`/api/brain/battles/${battle.id}`, {
        method: "POST",
        body: { action: "answer", choice, usedSimpler },
      });
      setBattle(data.battle);
      setResult(data.result ?? null);
      setSimplerText(null);
      setUsedSimpler(false);
      if (data.battle.status !== "active") {
        notify(
          data.battle.status === "won"
            ? `${data.battle.bossName} defeated! +${data.battle.xpAwarded} XP`
            : `Battle over — you earned +${data.battle.xpAwarded} XP for your effort.`
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not submit the answer.");
    } finally {
      setBusy(false);
    }
  };

  const requestSimpler = async () => {
    if (!battle) return;
    try {
      const data = await api<{ simpler: string; hint: string }>(
        `/api/brain/battles/${battle.id}`,
        { method: "POST", body: { action: "simpler" } }
      );
      setSimplerText(data.simpler);
      setUsedSimpler(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : "No simpler explanation right now.");
    }
  };

  const openHistory = async (summary: BattleSummaryView) => {
    setBusy(true);
    try {
      const data = await api<{ battle: BattleView }>(`/api/brain/battles/${summary.id}`);
      setSelectedHistory(data.battle);
      setBattle(null);
      setResult(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not open that battle.");
    } finally {
      setBusy(false);
    }
  };

  const current = battle && battle.status === "active" ? battle : null;
  const showing = selectedHistory ?? (battle && battle.status !== "active" ? battle : null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-5">
        {/* Setup */}
        <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-1">
            <Swords className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">Boss Battle Arena</h2>
          </div>
          <p className="text-xs text-[var(--kibo-muted)] mb-4">
            Answer five questions to defeat a subject guardian. Wrong answers cost a little energy, hints are always available, and difficulty adapts to your recent results.
          </p>

          {brain.battleableSubjects.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-5 text-center text-xs text-[var(--kibo-muted)]">
              No subjects have battle banks yet. Mathematics, Computer Science, Literature and Biology are supported.
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--kibo-muted)] mb-1">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-2 text-sm font-medium text-[var(--kibo-ink)]"
                >
                  {brain.battleableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busy || !!current}
                onClick={() => startBattle("subject_boss")}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50"
              >
                <Swords className="h-4 w-4" />
                Subject Boss
              </button>
              <button
                type="button"
                disabled={busy || !!current || dueForSubject === 0}
                onClick={() => startBattle("revision_drill")}
                title={dueForSubject === 0 ? "No topics are due in this subject" : "Battle built from your due topics"}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-4 py-2.5 text-sm font-semibold text-[var(--kibo-ink)] transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
              >
                <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
                Revision Drill ({dueForSubject} due)
              </button>
            </div>
          )}
        </section>

        {/* Active battle */}
        {current && (
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <BattleHeader battle={current} />

            {current.currentQuestion && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--kibo-muted)]">
                  <span>
                    Question {current.currentIndex + 1} of {current.totalQuestions} · {current.currentQuestion.topic}
                  </span>
                  <span className="font-mono-tabular">
                    Difficulty {current.currentQuestion.difficulty}
                    {current.currentAttempts > 0 ? " · second chance" : ""}
                  </span>
                </div>

                <p className="rounded-2xl bg-[var(--kibo-surface-alt)] p-5 text-base font-semibold leading-relaxed text-[var(--kibo-ink)]">
                  {current.currentQuestion.prompt}
                </p>

                {result && !result.advanced && result.hint && (
                  <div className="flex gap-2 rounded-xl bg-amber-500/12 p-3 text-xs text-amber-900 dark:text-amber-200">
                    <Lightbulb className="h-4 w-4 shrink-0" />
                    <p>
                      <span className="font-semibold">Hint: </span>
                      {result.hint} Try once more.
                    </p>
                  </div>
                )}

                {result && result.advanced && (
                  <div
                    className={`rounded-xl p-3.5 text-xs ${
                      result.correct
                        ? "bg-emerald-500/12 text-emerald-900 dark:text-emerald-200"
                        : "bg-rose-500/10 text-rose-900 dark:text-rose-200"
                    }`}
                  >
                    <p className="font-semibold">
                      {result.correct
                        ? "Correct! The guardian takes damage."
                        : result.revealed
                        ? `Not quite. The answer was: ${result.correctAnswer}`
                        : "Correct!"}
                    </p>
                    {result.explanation && <p className="mt-1.5">{result.explanation}</p>}
                    {result.simpler && (
                      <p className="mt-1.5 italic text-[var(--kibo-muted)]">In simple terms: {result.simpler}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setResult(null)}
                      className="mt-3 cursor-pointer rounded-lg bg-[var(--kibo-ink)] px-3 py-1.5 text-[11px] font-semibold text-[var(--kibo-surface)]"
                    >
                      Continue
                    </button>
                  </div>
                )}

                {!result?.advanced && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {current.currentQuestion.options.map((opt, idx) => (
                      <button
                        key={`${current.currentIndex}-${idx}`}
                        type="button"
                        disabled={busy || (!!result && result.advanced)}
                        onClick={() => answer(idx)}
                        className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-4 py-3 text-left text-sm font-medium text-[var(--kibo-ink)] transition hover:border-rose-400/70 hover:bg-rose-500/10 disabled:opacity-50"
                      >
                        <span className="mr-2 font-mono-tabular text-xs text-[var(--kibo-muted)]">{String.fromCharCode(65 + idx)}</span>
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={requestSimpler}
                    disabled={busy || !!result?.advanced}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--kibo-border)] bg-[var(--kibo-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--kibo-ink)] hover:bg-[var(--kibo-surface-alt)] disabled:opacity-50"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-sky-600" />
                    Explain more simply
                  </button>
                  {simplerText && (
                    <span className="text-xs text-[var(--kibo-muted)]">
                      {simplerText} <span className="italic">(answers after this count as assisted)</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Finished battle summary */}
        {showing && (
          <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
            <BattleHeader battle={showing} />
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-[var(--kibo-surface-alt)] p-3">
                <p className="text-[11px] text-[var(--kibo-muted)]">Result</p>
                <p className={`text-sm font-bold capitalize ${showing.status === "won" ? "text-emerald-700 dark:text-emerald-300" : "text-[var(--kibo-ink)]"}`}>
                  {showing.status === "won" ? "Victory" : "Practice complete"}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--kibo-surface-alt)] p-3">
                <p className="text-[11px] text-[var(--kibo-muted)]">Correct</p>
                <p className="font-mono-tabular text-sm font-bold text-[var(--kibo-ink)]">
                  {showing.correctCount}/{showing.totalQuestions}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-500/12 p-3">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Rewards</p>
                <p className="font-mono-tabular text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  +{showing.xpAwarded} XP · +{showing.pointsAwarded} pts
                </p>
              </div>
            </div>

            <ol className="mt-5 space-y-2.5">
              {showing.review.map((item) => (
                <li
                  key={item.questionIndex}
                  className="rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--kibo-ink)]">
                      {item.questionIndex + 1}. {item.prompt}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        item.correct
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {item.correct ? "Correct" : "Missed"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--kibo-muted)]">
                    {item.topic} · Answer: {item.correctAnswer}
                    {item.usedSimpler ? " · used simpler explanation" : ""}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--kibo-ink)]">{item.explanation}</p>
                </li>
              ))}
            </ol>

            {selectedHistory && (
              <button
                type="button"
                onClick={() => setSelectedHistory(null)}
                className="mt-4 cursor-pointer text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
              >
                Close review
              </button>
            )}
          </section>
        )}
      </div>

      {/* Challenge history */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">Challenge History</h2>
          </div>
          {brain.battles.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-5 text-center text-xs text-[var(--kibo-muted)]">
              No battles yet. Your first guardian is waiting.
            </p>
          ) : (
            <ul className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {brain.battles.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    disabled={b.status === "active" || busy}
                    onClick={() => openHistory(b)}
                    className="w-full cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 px-3 py-2 text-left transition hover:bg-[var(--kibo-surface-alt)] disabled:cursor-default disabled:opacity-70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--kibo-ink)] truncate">{b.bossName}</span>
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          b.status === "won"
                            ? "text-emerald-700 dark:text-emerald-300"
                            : b.status === "lost"
                            ? "text-[var(--kibo-muted)]"
                            : "text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {b.status === "active" ? "In progress" : b.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--kibo-muted)]">
                      {b.subjectName} · {b.kind === "revision_drill" ? "Revision drill" : "Subject boss"} · {b.correctCount}/{b.totalQuestions} correct
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function BattleHeader({ battle }: { battle: BattleView | BattleSummaryView }) {
  const isView = "bossHp" in battle;
  const bossPct = isView ? Math.round((battle.bossHp / battle.bossMaxHp) * 100) : 100;
  const playerPct = isView ? Math.round((battle.playerHp / battle.playerMaxHp) * 100) : 100;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--kibo-muted)]">
            {battle.subjectName} · Difficulty {battle.difficulty}
          </p>
          <h3 className="text-base font-bold text-[var(--kibo-ink)]">{battle.bossName}</h3>
        </div>
        <Flame className="h-5 w-5 text-rose-500" />
      </div>
      {isView && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] font-medium text-[var(--kibo-muted)] mb-1">
              <span className="flex items-center gap-1"><Swords className="h-3 w-3" /> Guardian HP</span>
              <span className="font-mono-tabular">{battle.bossHp}/{battle.bossMaxHp}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div className="h-full rounded-full bg-rose-500 transition-all duration-500" style={{ width: `${bossPct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[11px] font-medium text-[var(--kibo-muted)] mb-1">
              <span className="flex items-center gap-1"><Heart className="h-3 w-3" /> KIBO energy</span>
              <span className="font-mono-tabular">{battle.playerHp}/{battle.playerMaxHp}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${playerPct}%` }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
