"use client";

import React from "react";
import { Bell, CheckCheck, Moon, X } from "lucide-react";
import type { NotificationItem } from "@/db/schema";

interface NotificationCenterProps {
  open: boolean;
  notifications: NotificationItem[];
  quietHoursActive: boolean;
  onClose: () => void;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
}

export function NotificationCenter({
  open,
  notifications,
  quietHoursActive,
  onClose,
  onMarkRead,
  onMarkAllRead,
}: NotificationCenterProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--kibo-border)] bg-[var(--kibo-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--kibo-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-[var(--kibo-ink)]">
              Notifications ({unreadCount} unread)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="cursor-pointer rounded-lg p-1 text-[var(--kibo-muted)] hover:bg-[var(--kibo-surface-alt)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {quietHoursActive && (
          <div className="flex items-center gap-2 border-b border-[var(--kibo-border)] bg-indigo-500/10 px-5 py-2.5 text-xs text-indigo-800 dark:text-indigo-200">
            <Moon className="h-3.5 w-3.5 shrink-0" />
            <span>Quiet hours active — new gentle reminders are paused.</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--kibo-border)] p-8 text-center text-xs text-[var(--kibo-muted)]">
              All quiet in the sanctuary. Achievement unlocks and configured reminders appear here.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                onClick={() => !item.isRead && onMarkRead(item.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  item.isRead
                    ? "border-[var(--kibo-border)] bg-[var(--kibo-surface-alt)]/40 opacity-75"
                    : "border-emerald-500/40 bg-emerald-500/8"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--kibo-muted)] dark:bg-white/10">
                    {item.category}
                  </span>
                  <span className="text-[11px] text-[var(--kibo-muted)]">
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[var(--kibo-ink)]">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-[var(--kibo-muted)]">
                  {item.message}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
