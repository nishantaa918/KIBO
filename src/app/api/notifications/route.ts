import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { notificationsLog } from "@/db/schema";
import { isWithinQuietHours } from "@/lib/kibo/notifications-engine";
import {
  ensureProfileSeeded,
  getFullCompanionSnapshot,
} from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const profile = await ensureProfileSeeded();
    const body = await req.json();

    if (body?.action === "mark_read") {
      const id = Number(body.id);
      if (Number.isFinite(id)) {
        await db
          .update(notificationsLog)
          .set({ isRead: true })
          .where(
            and(
              eq(notificationsLog.id, id),
              eq(notificationsLog.profileId, profile.id)
            )
          );
      }
    } else if (body?.action === "mark_all_read") {
      await db
        .update(notificationsLog)
        .set({ isRead: true })
        .where(eq(notificationsLog.profileId, profile.id));
    } else if (body?.action === "test_reminder") {
      if (isWithinQuietHours(profile.notificationSettings)) {
        return Response.json(
          {
            suppressedByQuietHours: true,
            message:
              "Quiet hours are currently active — reminder held back gently.",
            snapshot: await getFullCompanionSnapshot(),
          },
          { status: 200 }
        );
      }
      await db.insert(notificationsLog).values({
        profileId: profile.id,
        category: "routine",
        title: "Sanctuary Check-in",
        message: "KIBO's gentle reminder channel is working smoothly.",
        dedupeKey: `manual-test-${Date.now()}`,
      });
    }

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Notification action failed",
      },
      { status: 400 }
    );
  }
}
