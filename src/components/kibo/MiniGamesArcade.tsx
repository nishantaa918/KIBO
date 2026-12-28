"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Brain,
  Calculator,
  Gamepad2,
  Languages,
  Puzzle,
  RotateCcw,
  Trophy,
} from "lucide-react";
import type { GameRecord } from "@/db/schema";

type GameType = "memory" | "pattern" | "math" | "vocab";
type Difficulty = "easy" | "medium" | "hard";

interface MiniGamesArcadeProps {
  gameRecords: GameRecord[];
  onStartGameToken: (
    gameType: GameType,
    difficulty: Difficulty
  ) => Promise<string>;
  onCompleteGame: (payload: {
    sessionToken: string;
    gameType: GameType;
    difficulty: Difficulty;
    score: number;
    accuracy: number;
    durationSeconds: number;
  }) => Promise<{ pointsEarned: number }>;
}

const GAME_META: Record<
  GameType,
  {
    title: string;
    tagline: string;
    instructions: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }
> = {
  memory: {
    title: "Memory Glyph Match",
    tagline: "Spatial & visual recall",
    instructions:
      "Flip cards two at a time to uncover matching scholarly glyphs in as few moves as possible.",
    icon: Puzzle,
    accent: "#3A7D5C",
  },
  pattern: {
    title: "Sequence & Pattern Lab",
    tagline: "Logical reasoning",
    instructions:
      "Inspect each numeric or symbolic progression over 5 rounds and identify the value that completes the rule.",
    icon: Brain,
    accent: "#4A5D8F",
  },
  math: {
    title: "Quick Math Sprint",
    tagline: "Mental arithmetic agility",
    instructions:
      "Solve 8 adaptive equations accurately. Consecutive correct answers build a combo score bonus!",
    icon: Calculator,
    accent: "#D9822B",
  },
  vocab: {
    title: "Lexicon Word Weaver",
    tagline: "Academic vocabulary & roots",
    instructions:
      "Match precise definitions and Latin/Greek root clues across 6 curated scholarly terms.",
    icon: Languages,
    accent: "#7C5295",
  },
};

const GLYPHS = ["∑", "π", "Δ", "Ω", "✦", "✿", "❖", "◈", "∞", "⚛"];

interface PatternQuestion {
  sequence: string[];
  options: string[];
  answer: string;
  rule: string;
}

function buildPatternQuestions(difficulty: Difficulty): PatternQuestion[] {
  const questions: PatternQuestion[] = [];
  for (let i = 0; i < 5; i++) {
    if (difficulty === "easy") {
      const start = 2 + Math.floor(Math.random() * 8);
      const step = 2 + Math.floor(Math.random() * 5);
      const seq = [start, start + step, start + step * 2, start + step * 3];
      const ans = start + step * 4;
      const opts = new Set([ans, ans + step, ans - 2, ans + 3]);
      questions.push({
        sequence: [...seq.map(String), "?"],
        options: shuffle(Array.from(opts).map(String)),
        answer: String(ans),
        rule: `Add ${step} at each step.`,
      });
    } else if (difficulty === "medium") {
      if (i % 2 === 0) {
        // Increasing difference: +2, +4, +6, +8
        const base = 1 + Math.floor(Math.random() * 6);
        const seq = [base, base + 2, base + 6, base + 12];
        const ans = base + 20;
        const opts = new Set([ans, ans - 2, ans + 4, ans + 6]);
        questions.push({
          sequence: [...seq.map(String), "?"],
          options: shuffle(Array.from(opts).map(String)),
          answer: String(ans),
          rule: "Step increases by +2 each turn (+2, +4, +6, +8).",
        });
      } else {
        // Alternating symbol pattern
        const symbols = ["▲", "●", "◆", "★"];
        const a = symbols[i % symbols.length];
        const b = symbols[(i + 1) % symbols.length];
        const c = symbols[(i + 2) % symbols.length];
        questions.push({
          sequence: [a, b, c, a, b, "?"],
          options: shuffle([a, b, c, symbols[(i + 3) % symbols.length]]),
          answer: c,
          rule: `Repeating 3-part cycle (${a} → ${b} → ${c}).`,
        });
      }
    } else {
      if (i % 2 === 0) {
        // Double + 1 or Double - 1
        const start = 2 + (i % 3);
        const s1 = start;
        const s2 = s1 * 2 + 1;
        const s3 = s2 * 2 + 1;
        const s4 = s3 * 2 + 1;
        const ans = s4 * 2 + 1;
        const opts = new Set([ans, ans - 2, ans + 4, s4 * 2]);
        questions.push({
          sequence: [String(s1), String(s2), String(s3), String(s4), "?"],
          options: shuffle(Array.from(opts).map(String)),
          answer: String(ans),
          rule: "Each term doubles the previous term and adds 1.",
        });
      } else {
        // Fibonacci-like sum of previous two
        const a = 2 + (i % 4);
        const b = 3 + (i % 3);
        const c = a + b;
        const d = b + c;
        const ans = c + d;
        const opts = new Set([ans, ans + 2, ans - 3, d + 4]);
        questions.push({
          sequence: [String(a), String(b), String(c), String(d), "?"],
          options: shuffle(Array.from(opts).map(String)),
          answer: String(ans),
          rule: "Each number equals the sum of the two preceding numbers.",
        });
      }
    }
  }
  return questions;
}

interface MathQuestion {
  prompt: string;
  options: number[];
  answer: number;
}

function buildMathQuestions(difficulty: Difficulty): MathQuestion[] {
  const list: MathQuestion[] = [];
  for (let i = 0; i < 8; i++) {
    let prompt = "";
    let answer = 0;

    if (difficulty === "easy") {
      const a = 6 + Math.floor(Math.random() * 18);
      const b = 4 + Math.floor(Math.random() * 14);
      if (i % 3 === 0) {
        prompt = `${a} + ${b} = ?`;
        answer = a + b;
      } else if (i % 3 === 1) {
        const hi = Math.max(a, b) + 5;
        const lo = Math.min(a, b);
        prompt = `${hi} − ${lo} = ?`;
        answer = hi - lo;
      } else {
        const x = 3 + Math.floor(Math.random() * 7);
        const y = 3 + Math.floor(Math.random() * 7);
        prompt = `${x} × ${y} = ?`;
        answer = x * y;
      }
    } else if (difficulty === "medium") {
      if (i % 2 === 0) {
        const x = 4 + Math.floor(Math.random() * 9);
        const y = 5 + Math.floor(Math.random() * 9);
        prompt = `? × ${y} = ${x * y}`;
        answer = x;
      } else {
        const a = 12 + Math.floor(Math.random() * 25);
        const b = 8 + Math.floor(Math.random() * 15);
        const c = 3 + Math.floor(Math.random() * 9);
        prompt = `(${a} + ${b}) − ${c} = ?`;
        answer = a + b - c;
      }
    } else {
      if (i % 3 === 0) {
        const x = 4 + Math.floor(Math.random() * 11);
        const m = 2 + Math.floor(Math.random() * 4);
        const k = 3 + Math.floor(Math.random() * 9);
        prompt = `If ${m}x + ${k} = ${m * x + k}, what is x?`;
        answer = x;
      } else if (i % 3 === 1) {
        const base = (4 + Math.floor(Math.random() * 12)) * 10;
        const pct = [10, 20, 25, 50][i % 4];
        prompt = `${pct}% of ${base} = ?`;
        answer = Math.round((pct / 100) * base);
      } else {
        const a = 6 + Math.floor(Math.random() * 9);
        const b = 4 + Math.floor(Math.random() * 8);
        const c = 5 + Math.floor(Math.random() * 12);
        prompt = `${a} × ${b} + ${c} = ?`;
        answer = a * b + c;
      }
    }

    const opts = new Set([answer]);
    while (opts.size < 4) {
      const delta = (Math.floor(Math.random() * 9) + 1) * (Math.random() > 0.5 ? 1 : -1);
      if (answer + delta >= 0) opts.add(answer + delta);
    }
    list.push({
      prompt,
      options: shuffle(Array.from(opts)),
      answer,
    });
  }
  return list;
}

const VOCAB_BANK: Record<
  Difficulty,
  Array<{ word: string; clue: string; root: string }>
> = {
  easy: [
    { word: "Lucid", clue: "Expressed clearly and easy to understand.", root: "Latin lux (light)" },
    { word: "Diligent", clue: "Showing steady, careful effort in one's work.", root: "Latin diligere (value, take care)" },
    { word: "Vivid", clue: "Producing strong, bright, memorable mental images.", root: "Latin vivere (to live)" },
    { word: "Resilient", clue: "Able to recover smoothly after difficulty.", root: "Latin resilire (spring back)" },
    { word: "Candid", clue: "Truthful, direct, and straightforward.", root: "Latin candidus (pure, bright)" },
    { word: "Concise", clue: "Giving a lot of information clearly in few words.", root: "Latin concidere (cut short)" },
    { word: "Harmony", clue: "Agreement or pleasing arrangement of parts.", root: "Greek harmonia (joining)" },
  ],
  medium: [
    { word: "Synthesis", clue: "Combining separate ideas into a unified whole.", root: "Greek syn- (together) + tithenai (put)" },
    { word: "Nuance", clue: "A subtle distinction in meaning, tone, or expression.", root: "French nuer (to shade)" },
    { word: "Empirical", clue: "Based on observation and experiment rather than pure theory.", root: "Greek empeiria (experience)" },
    { word: "Catalyst", clue: "Something that speeds up a change or reaction.", root: "Greek kata- (down) + lyein (loosen)" },
    { word: "Pragmatic", clue: "Dealing with problems practically and realistically.", root: "Greek pragma (deed, affair)" },
    { word: "Eloquence", clue: "Fluent, persuasive, and graceful speaking or writing.", root: "Latin e- (out) + loqui (speak)" },
    { word: "Altruism", clue: "Selfless concern for the well-being of others.", root: "Latin alter (other)" },
  ],
  hard: [
    { word: "Epistemology", clue: "The study of how we know what we know and justify beliefs.", root: "Greek episteme (knowledge)" },
    { word: "Ubiquitous", clue: "Seeming to appear or exist everywhere at once.", root: "Latin ubique (everywhere)" },
    { word: "Equanimity", clue: "Mental calmness and composure, especially under stress.", root: "Latin aequus (even) + animus (mind)" },
    { word: "Heuristic", clue: "A practical problem-solving shortcut that learns by trial.", root: "Greek heuriskein (to discover)" },
    { word: "Parsimony", clue: "Preference for the simplest explanation with fewest assumptions.", root: "Latin parcere (to spare)" },
    { word: "Sanguine", clue: "Optimistic and positive, especially in a tough situation.", root: "Latin sanguis (warm vitality)" },
    { word: "Axiomatic", clue: "Self-evident or accepted as an unquestioned starting principle.", root: "Greek axioma (worthy premise)" },
  ],
};

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function MiniGamesArcade({
  gameRecords,
  onStartGameToken,
  onCompleteGame,
}: MiniGamesArcadeProps) {
  const [activeGame, setActiveGame] = useState<GameType>("memory");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<"lobby" | "playing" | "done">("lobby");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resultSummary, setResultSummary] = useState<{
    score: number;
    accuracy: number;
    pointsEarned: number;
    durationSeconds: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Memory state
  const [memoryCards, setMemoryCards] = useState<
    Array<{ id: number; glyph: string; matched: boolean }>
  >([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);

  // Quiz state for pattern / math / vocab
  const [patternQs, setPatternQs] = useState<PatternQuestion[]>([]);
  const [mathQs, setMathQs] = useState<MathQuestion[]>([]);
  const [vocabQs, setVocabQs] = useState<
    Array<{ word: string; clue: string; root: string; options: string[] }>
  >([]);
  const [qIndex, setQIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);

  const personalBests = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of gameRecords) {
      const key = `${r.gameType}:${r.difficulty}`;
      if (!map[key] || r.score > map[key]) {
        map[key] = r.score;
      }
    }
    return map;
  }, [gameRecords]);

  const startRound = async (gType: GameType, diff: Difficulty) => {
    setResultSummary(null);
    setLastFeedback(null);
    const token = await onStartGameToken(gType, diff);
    setSessionToken(token);
    setElapsedSeconds(0);
    setPhase("playing");

    if (gType === "memory") {
      const pairsCount = diff === "hard" ? 10 : diff === "medium" ? 8 : 6;
      const picked = GLYPHS.slice(0, pairsCount);
      const deck = shuffle([...picked, ...picked]).map((glyph, idx) => ({
        id: idx,
        glyph,
        matched: false,
      }));
      setMemoryCards(deck);
      setFlippedIndices([]);
      setMemoryMoves(0);
    } else if (gType === "pattern") {
      setPatternQs(buildPatternQuestions(diff));
      setQIndex(0);
      setCorrectCount(0);
      setQuizScore(0);
    } else if (gType === "math") {
      setMathQs(buildMathQuestions(diff));
      setQIndex(0);
      setCorrectCount(0);
      setCombo(0);
      setQuizScore(0);
    } else if (gType === "vocab") {
      const bank = VOCAB_BANK[diff];
      const chosen = shuffle(bank).slice(0, 6);
      const formatted = chosen.map((item) => {
        const distractors = shuffle(
          bank.filter((b) => b.word !== item.word).map((b) => b.word)
        ).slice(0, 3);
        return {
          ...item,
          options: shuffle([item.word, ...distractors]),
        };
      });
      setVocabQs(formatted);
      setQIndex(0);
      setCorrectCount(0);
      setQuizScore(0);
    }
  };

  const finishRound = async (finalScore: number, accuracy: number) => {
    if (!sessionToken || submitting) return;
    setSubmitting(true);
    const durationSeconds = Math.max(2, elapsedSeconds);
    try {
      const res = await onCompleteGame({
        sessionToken,
        gameType: activeGame,
        difficulty,
        score: finalScore,
        accuracy,
        durationSeconds,
      });
      setResultSummary({
        score: finalScore,
        accuracy,
        pointsEarned: res.pointsEarned,
        durationSeconds,
      });
      setSessionToken(null);
      setPhase("done");
    } finally {
      setSubmitting(false);
    }
  };

  // Memory card click handler
  const handleMemoryFlip = (index: number) => {
    if (
      phase !== "playing" ||
      flippedIndices.length >= 2 ||
      flippedIndices.includes(index) ||
      memoryCards[index]?.matched
    ) {
      return;
    }

    const nextFlipped = [...flippedIndices, index];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = memoryMoves + 1;
      setMemoryMoves(nextMoves);
      const [firstIdx, secondIdx] = nextFlipped;
      const first = memoryCards[firstIdx];
      const second = memoryCards[secondIdx];

      if (first.glyph === second.glyph) {
        const updated = memoryCards.map((c, idx) =>
          idx === firstIdx || idx === secondIdx ? { ...c, matched: true } : c
        );
        setMemoryCards(updated);
        setFlippedIndices([]);

        if (updated.every((c) => c.matched)) {
          const pairs = updated.length / 2;
          const accuracy = Math.min(
            100,
            Math.max(40, Math.round((pairs / nextMoves) * 100))
          );
          const score = Math.max(100, pairs * 80 - (nextMoves - pairs) * 15);
          void finishRound(score, accuracy);
        }
      } else {
        setTimeout(() => {
          setFlippedIndices([]);
        }, 620);
      }
    }
  };

  // Quiz answer handler for pattern/math/vocab
  const handleQuizAnswer = (selected: string | number) => {
    if (phase !== "playing" || submitting) return;

    if (activeGame === "pattern") {
      const q = patternQs[qIndex];
      const isRight = String(selected) === q.answer;
      const nextCorrect = correctCount + (isRight ? 1 : 0);
      const nextScore = quizScore + (isRight ? 100 : 10);
      setCorrectCount(nextCorrect);
      setQuizScore(nextScore);
      setLastFeedback(isRight ? `Correct! ${q.rule}` : `Answer: ${q.answer} — ${q.rule}`);

      if (qIndex + 1 >= patternQs.length) {
        const acc = Math.round((nextCorrect / patternQs.length) * 100);
        void finishRound(nextScore, acc);
      } else {
        setQIndex(qIndex + 1);
      }
    } else if (activeGame === "math") {
      const q = mathQs[qIndex];
      const isRight = Number(selected) === q.answer;
      const nextCombo = isRight ? combo + 1 : 0;
      const nextCorrect = correctCount + (isRight ? 1 : 0);
      const nextScore = quizScore + (isRight ? 60 + nextCombo * 15 : 0);
      setCombo(nextCombo);
      setCorrectCount(nextCorrect);
      setQuizScore(nextScore);
      setLastFeedback(isRight ? `Spot on! (${nextCombo}x combo)` : `Expected ${q.answer}`);

      if (qIndex + 1 >= mathQs.length) {
        const acc = Math.round((nextCorrect / mathQs.length) * 100);
        void finishRound(nextScore, acc);
      } else {
        setQIndex(qIndex + 1);
      }
    } else if (activeGame === "vocab") {
      const q = vocabQs[qIndex];
      const isRight = String(selected) === q.word;
      const nextCorrect = correctCount + (isRight ? 1 : 0);
      const nextScore = quizScore + (isRight ? 90 : 10);
      setCorrectCount(nextCorrect);
      setQuizScore(nextScore);
      setLastFeedback(
        isRight
          ? `Exact match: ${q.word} (${q.root})`
          : `The word was ${q.word} (${q.root})`
      );

      if (qIndex + 1 >= vocabQs.length) {
        const acc = Math.round((nextCorrect / vocabQs.length) * 100);
        void finishRound(nextScore, acc);
      } else {
        setQIndex(qIndex + 1);
      }
    }
  };

  const handleSelectGame = (nextGame: GameType) => {
    setActiveGame(nextGame);
    setPhase("lobby");
    setResultSummary(null);
    setLastFeedback(null);
  };

  const handleSelectDifficulty = (nextDiff: Difficulty) => {
    setDifficulty(nextDiff);
    setPhase("lobby");
    setResultSummary(null);
    setLastFeedback(null);
  };

  const meta = GAME_META[activeGame];
  const bestForCurrent = personalBests[`${activeGame}:${difficulty}`] ?? 0;

  return (
    <div className="space-y-5">
      {/* Game Selector Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(GAME_META) as GameType[]).map((key) => {
          const item = GAME_META[key];
          const Icon = item.icon;
          const active = activeGame === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectGame(key)}
              className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-emerald-500 bg-[var(--kibo-surface)] shadow-sm"
                  : "border-[var(--kibo-border)] bg-[var(--kibo-surface)]/75 hover:bg-[var(--kibo-surface)]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: item.accent }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-semibold text-[var(--kibo-ink)] truncate">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-[var(--kibo-muted)] truncate">
                    {item.tagline}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Play Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-[var(--kibo-border)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--kibo-ink)]">
                {meta.title}
              </h2>
              <p className="text-xs text-[var(--kibo-muted)] mt-0.5">
                {meta.instructions}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] p-1 text-xs font-semibold">
              {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleSelectDifficulty(d)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 capitalize transition ${
                    difficulty === d
                      ? "bg-[var(--kibo-surface)] text-[var(--kibo-ink)] shadow-xs"
                      : "text-[var(--kibo-muted)]"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {phase === "lobby" && (
            <div className="py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Gamepad2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-[var(--kibo-ink)]">
                Difficulty: <span className="capitalize font-semibold">{difficulty}</span>
              </p>
              <p className="mt-1 text-xs text-[var(--kibo-muted)]">
                Personal best at this level:{" "}
                <span className="font-mono-tabular font-semibold">
                  {bestForCurrent > 0 ? bestForCurrent : "—"}
                </span>
              </p>
              <button
                type="button"
                onClick={() => startRound(activeGame, difficulty)}
                className="mt-5 cursor-pointer rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                Start Cognitive Challenge
              </button>
            </div>
          )}

          {phase === "playing" && activeGame === "memory" && (
            <div>
              <div className="flex justify-between text-xs font-medium text-[var(--kibo-muted)] mb-3">
                <span>Moves: {memoryMoves}</span>
                <span>
                  Matched: {memoryCards.filter((c) => c.matched).length / 2}/
                  {memoryCards.length / 2}
                </span>
              </div>
              <div
                className={`grid gap-2.5 ${
                  difficulty === "hard" ? "grid-cols-5" : "grid-cols-4"
                }`}
              >
                {memoryCards.map((card, idx) => {
                  const revealed = card.matched || flippedIndices.includes(idx);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleMemoryFlip(idx)}
                      className={`h-16 sm:h-20 cursor-pointer rounded-xl border text-xl sm:text-2xl font-bold transition-all ${
                        card.matched
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : revealed
                          ? "border-indigo-500 bg-[var(--kibo-surface-alt)] text-[var(--kibo-ink)]"
                          : "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] text-transparent hover:border-emerald-500/40"
                      }`}
                    >
                      {revealed ? card.glyph : "?"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {phase === "playing" && activeGame === "pattern" && patternQs[qIndex] && (
            <div className="space-y-4">
              <div className="flex justify-between text-xs text-[var(--kibo-muted)]">
                <span>
                  Round {qIndex + 1} of {patternQs.length}
                </span>
                <span className="font-mono-tabular font-semibold">
                  Score: {quizScore}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-2xl bg-[var(--kibo-surface-alt)] p-5">
                {patternQs[qIndex].sequence.map((token, i) => (
                  <span
                    key={i}
                    className={`flex h-12 min-w-[48px] items-center justify-center rounded-xl border px-3 font-mono-tabular text-lg font-bold ${
                      token === "?"
                        ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "border-[var(--kibo-border)] bg-[var(--kibo-surface)] text-[var(--kibo-ink)]"
                    }`}
                  >
                    {token}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {patternQs[qIndex].options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleQuizAnswer(opt)}
                    className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] py-3 font-mono-tabular text-base font-semibold text-[var(--kibo-ink)] transition hover:border-indigo-500 hover:bg-indigo-500/10"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === "playing" && activeGame === "math" && mathQs[qIndex] && (
            <div className="space-y-4">
              <div className="flex justify-between text-xs text-[var(--kibo-muted)]">
                <span>
                  Problem {qIndex + 1} of {mathQs.length} · Combo {combo}x
                </span>
                <span className="font-mono-tabular font-semibold">
                  Score: {quizScore}
                </span>
              </div>
              <div className="rounded-2xl bg-[var(--kibo-surface-alt)] p-6 text-center font-mono-tabular text-2xl sm:text-3xl font-bold text-[var(--kibo-ink)]">
                {mathQs[qIndex].prompt}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {mathQs[qIndex].options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleQuizAnswer(opt)}
                    className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] py-3 font-mono-tabular text-lg font-semibold text-[var(--kibo-ink)] transition hover:border-amber-500 hover:bg-amber-500/10"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === "playing" && activeGame === "vocab" && vocabQs[qIndex] && (
            <div className="space-y-4">
              <div className="flex justify-between text-xs text-[var(--kibo-muted)]">
                <span>
                  Word {qIndex + 1} of {vocabQs.length}
                </span>
                <span className="font-mono-tabular font-semibold">
                  Score: {quizScore}
                </span>
              </div>
              <div className="rounded-2xl bg-[var(--kibo-surface-alt)] p-5">
                <p className="text-sm sm:text-base font-semibold text-[var(--kibo-ink)]">
                  “{vocabQs[qIndex].clue}”
                </p>
                <p className="mt-2 text-xs text-[var(--kibo-muted)]">
                  Root hint: {vocabQs[qIndex].root}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vocabQs[qIndex].options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleQuizAnswer(opt)}
                    className="cursor-pointer rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--kibo-ink)] transition hover:border-purple-500 hover:bg-purple-500/10"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {lastFeedback && phase === "playing" && (
            <p className="mt-3 text-center text-xs font-medium text-[var(--kibo-muted)]">
              {lastFeedback}
            </p>
          )}

          {phase === "done" && resultSummary && (
            <div className="py-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                <Trophy className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-[var(--kibo-ink)]">
                Challenge Complete!
              </h3>
              <p className="mt-1 text-xs text-[var(--kibo-muted)]">
                {lastFeedback || "Great mental exercise alongside KIBO."}
              </p>

              <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[var(--kibo-surface-alt)] p-3">
                  <p className="text-[11px] text-[var(--kibo-muted)]">Score</p>
                  <p className="font-mono-tabular text-base font-bold text-[var(--kibo-ink)]">
                    {resultSummary.score}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--kibo-surface-alt)] p-3">
                  <p className="text-[11px] text-[var(--kibo-muted)]">Accuracy</p>
                  <p className="font-mono-tabular text-base font-bold text-[var(--kibo-ink)]">
                    {resultSummary.accuracy}%
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-500/15 p-3">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Reward
                  </p>
                  <p className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-300">
                    +{resultSummary.pointsEarned} pts
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => startRound(activeGame, difficulty)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
            </div>
          )}
        </div>

        {/* Recent Cognitive Game History */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[var(--kibo-ink)] mb-1">
            Recent Arcade Runs
          </h3>
          <p className="text-xs text-[var(--kibo-muted)] mb-3.5">
            Each round awards verified points & builds KIBO&apos;s Playfulness and Confidence.
          </p>

          {gameRecords.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--kibo-border)] p-6 text-center text-xs text-[var(--kibo-muted)]">
              Complete any cognitive activity to record your first run.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {gameRecords.slice(0, 10).map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--kibo-ink)] truncate">
                      {GAME_META[rec.gameType as GameType]?.title ?? rec.gameType}
                    </p>
                    <p className="text-[11px] capitalize text-[var(--kibo-muted)]">
                      {rec.difficulty} · {rec.accuracy}% acc
                    </p>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <p className="font-semibold text-[var(--kibo-ink)]">
                      {rec.score}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      +{rec.pointsEarned} pts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
