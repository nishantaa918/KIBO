"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { completeSession } from "./api";
import type { Duration } from "./settings";
import { isSubject } from "./subjects";
import type { SessionResult, SubjectKey } from "./types";

export type TimerStatus = "idle" | "running" | "paused" | "done";

interface SavedTimer {
  status: "running" | "paused";
  durationMin: number;
  subject: SubjectKey;
  startedAt: number;
  endAt: number;
  remainingMs: number;
}

const KEY = "kibo.timer.v1";

export const clearSavedTimer = () => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

/**
 * Clock-based Pomodoro timer: remaining time is always derived from an
 * end timestamp, so it stays correct when iPadOS suspends the tab.
 */
export function useFocusTimer(options: {
  defaultDuration: Duration;
  defaultSubject: SubjectKey;
  onCompleted: (result: SessionResult, completed: boolean) => void;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState<TimerStatus>("idle");
  const [durationMin, setDurationMinState] = useState<Duration>(options.defaultDuration);
  const [subject, setSubjectState] = useState<SubjectKey>(options.defaultSubject);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(options.defaultDuration * 60_000);
  const [saving, setSaving] = useState(false);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const statusRef = useRef(status);
  statusRef.current = status;
  const endAtRef = useRef(endAt);
  endAtRef.current = endAt;
  const remainingRef = useRef(remainingMs);
  remainingRef.current = remainingMs;
  const sessionRef = useRef<{ durationMin: number; subject: SubjectKey; startedAt: number } | null>(null);
  const completing = useRef(false);

  const persist = (s: SavedTimer) => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  };

  const submit = useCallback(
    async (p: {
      durationMin: number;
      subject: SubjectKey;
      startedAt: number;
      elapsedSec: number;
      completed: boolean;
      endedAt: number;
    }) => {
      if (completing.current) return;
      completing.current = true;
      setSaving(true);
      try {
        const result = await completeSession({
          subject: p.subject,
          durationMin: p.durationMin,
          elapsedSec: p.elapsedSec,
          completed: p.completed,
          startedAt: new Date(p.startedAt).toISOString(),
          endedAt: new Date(p.endedAt).toISOString(),
        });
        optionsRef.current.onCompleted(result, p.completed);
      } catch (err) {
        optionsRef.current.onError(err instanceof Error ? err.message : "Could not save the session");
      } finally {
        completing.current = false;
        setSaving(false);
      }
      clearSavedTimer();
    },
    []
  );

  /* Restore an interrupted session on mount. */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedTimer;
      if (!isSubject(saved.subject) || ![15, 25, 30, 45, 50].includes(saved.durationMin)) {
        clearSavedTimer();
        return;
      }
      setDurationMinState(saved.durationMin as Duration);
      setSubjectState(saved.subject);
      const now = Date.now();
      sessionRef.current = { durationMin: saved.durationMin, subject: saved.subject, startedAt: saved.startedAt };
      if (saved.status === "running") {
        if (saved.endAt <= now) {
          setStartedAt(saved.startedAt);
          setRemainingMs(0);
          setStatus("done");
          void submit({
            durationMin: saved.durationMin,
            subject: saved.subject,
            startedAt: saved.startedAt,
            elapsedSec: saved.durationMin * 60,
            completed: true,
            endedAt: saved.endAt,
          });
        } else {
          setStartedAt(saved.startedAt);
          setEndAt(saved.endAt);
          setRemainingMs(saved.endAt - now);
          setStatus("running");
        }
      } else {
        setStartedAt(saved.startedAt);
        setRemainingMs(Math.max(0, saved.remainingMs));
        setStatus("paused");
      }
    } catch {
      clearSavedTimer();
    }
  }, [submit]);

  const tick = useCallback(() => {
    const end = endAtRef.current;
    if (end == null) return;
    const remaining = end - Date.now();
    setRemainingMs(Math.max(0, remaining));
    if (remaining <= 0) {
      const session = sessionRef.current;
      setEndAt(null);
      setStatus("done");
      if (session) {
        void submit({
          durationMin: session.durationMin,
          subject: session.subject,
          startedAt: session.startedAt,
          elapsedSec: session.durationMin * 60,
          completed: true,
          endedAt: end,
        });
      }
    }
  }, [submit]);

  useEffect(() => {
    if (status !== "running") return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [status, tick]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [tick]);

  const begin = (resume: boolean) => {
    const now = Date.now();
    const remaining = resume ? Math.max(1000, remainingRef.current) : durationMin * 60_000;
    const start = resume && startedAt ? startedAt : now;
    sessionRef.current = { durationMin, subject, startedAt: start };
    setStartedAt(start);
    setEndAt(now + remaining);
    setRemainingMs(remaining);
    setStatus("running");
    persist({
      status: "running",
      durationMin,
      subject,
      startedAt: start,
      endAt: now + remaining,
      remainingMs: remaining,
    });
  };

  const start = () => begin(false);
  const resume = () => begin(true);

  const pause = () => {
    const end = endAtRef.current;
    if (end == null) return;
    const remaining = Math.max(0, end - Date.now());
    const session = sessionRef.current;
    setRemainingMs(remaining);
    setEndAt(null);
    setStatus("paused");
    if (session) {
      persist({
        status: "paused",
        durationMin: session.durationMin,
        subject: session.subject,
        startedAt: session.startedAt,
        endAt: 0,
        remainingMs: remaining,
      });
    }
  };

  const reset = () => {
    setEndAt(null);
    setStartedAt(null);
    sessionRef.current = null;
    setStatus("idle");
    setRemainingMs(durationMin * 60_000);
    clearSavedTimer();
  };

  const endEarly = () => {
    const session = sessionRef.current;
    const end = endAtRef.current;
    const remaining = end != null ? Math.max(0, end - Date.now()) : remainingRef.current;
    if (session) {
      const elapsedSec = Math.round(session.durationMin * 60 - remaining / 1000);
      if (elapsedSec >= 60) {
        void submit({
          durationMin: session.durationMin,
          subject: session.subject,
          startedAt: session.startedAt,
          elapsedSec,
          completed: false,
          endedAt: Date.now(),
        });
      }
    }
    setEndAt(null);
    setStartedAt(null);
    sessionRef.current = null;
    setStatus("idle");
    setRemainingMs(durationMin * 60_000);
    clearSavedTimer();
  };

  const setDurationMin = (d: Duration) => {
    if (statusRef.current !== "idle") return;
    setDurationMinState(d);
    setRemainingMs(d * 60_000);
  };

  const setSubject = (s: SubjectKey) => {
    if (statusRef.current !== "idle") return;
    setSubjectState(s);
  };

  const totalMs = durationMin * 60_000;
  const progress = status === "done" ? 1 : 1 - remainingMs / totalMs;

  return {
    status,
    durationMin,
    setDurationMin,
    subject,
    setSubject,
    startedAt,
    remainingMs,
    progress,
    saving,
    start,
    pause,
    resume,
    reset,
    endEarly,
  };
}
