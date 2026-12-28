"use client";

import React from "react";
import { MessageCircle, Sparkles } from "lucide-react";
import type { DialogueResponse } from "@/lib/kibo/dialogue-engine";
import type { PersonalityProfile } from "@/lib/kibo/personality";

interface DialoguePanelProps {
  petName: string;
  dialogue: DialogueResponse;
  personality: PersonalityProfile;
  isLoading: boolean;
  onChatPrompt: (
    topic:
      | "chat_next_study"
      | "chat_weekly_review"
      | "chat_encourage"
      | "chat_room"
  ) => void;
}

export function DialoguePanel({
  petName,
  dialogue,
  personality,
  isLoading,
  onChatPrompt,
}: DialoguePanelProps) {
  return (
    <div className="rounded-2xl border border-[var(--kibo-border)] bg-[var(--kibo-surface)] p-4 sm:p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            {petName} · {dialogue.moodLabel}
          </span>
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
            style={{ backgroundColor: personality.archetype.accentColor }}
          >
            {personality.archetype.title}
          </span>
        </div>
        <span className="text-xs text-[var(--kibo-muted)]">
          Context-aware companion
        </span>
      </div>

      <p className="text-sm sm:text-base leading-relaxed text-[var(--kibo-ink)] font-medium">
        “{dialogue.text}”
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs text-[var(--kibo-muted)] mr-1">
          <MessageCircle className="h-3.5 w-3.5" />
          Ask {petName}:
        </span>
        {[
          { topic: "chat_next_study" as const, label: "What should I study?" },
          { topic: "chat_weekly_review" as const, label: "How's my week?" },
          { topic: "chat_encourage" as const, label: "Encourage me" },
          { topic: "chat_room" as const, label: "Sanctuary tip" },
        ].map((item) => (
          <button
            key={item.topic}
            type="button"
            disabled={isLoading}
            onClick={() => onChatPrompt(item.topic)}
            className="cursor-pointer rounded-full border border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)] px-3 py-1 text-xs font-medium text-[var(--kibo-ink)] transition hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
