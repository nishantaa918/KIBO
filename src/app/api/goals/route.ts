import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { learningGoals } from "@/db/schema";
import {
  claimGoalCompletionBonus,
  ensureProfileSeeded,
  getFullCompanionSnapshot,
} from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const profile = await ensureProfileSeeded();
    const body = await req.json();

    if (body?.intent === "claim_bonus") {
      const goalId = Number(body.goalId);
      if (!Number.isFinite(goalId)) {
        return Response.json({ error: "Invalid goal id" }, { status: 400 });
      }
      const res = await claimGoalCompletionBonus(goalId);
      return Response.json(res);
    }

    const title = String(body?.title ?? "").trim().slice(0, 80);
    if (!title) {
      return Response.json({ error: "Goal title is required." }, { status: 400 });
    }

    const targetType = body?.targetType === "sessions" ? "sessions" : "minutes";
    const targetValue = Math.max(
      1,
      Math.min(2000, Number(body?.targetValue ?? (targetType === "sessions" ? 5 : 120)))
    );

    await db.insert(learningGoals).values({
      profileId: profile.id,
      subjectId: body?.subjectId ? Number(body.subjectId) : null,
      title,
      description: String(body?.description ?? "").trim().slice(0, 240),
      targetType,
      targetValue,
      dueDate: body?.dueDate ? String(body.dueDate) : null,
    });

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Goal operation failed" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const profile = await ensureProfileSeeded();
    const body = await req.json();
    const id = Number(body?.id);
    if (!Number.isFinite(id)) {
      return Response.json({ error: "Goal id is required." }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(learningGoals)
      .where(
        and(eq(learningGoals.id, id), eq(learningGoals.profileId, profile.id))
      )
      .limit(1);

    if (!existing) {
      return Response.json({ error: "Goal not found." }, { status: 404 });
    }

    const nextValue =
      body?.currentValue !== undefined
        ? Math.max(0, Number(body.currentValue))
        : existing.currentValue;
    const isCompleted =
      body?.status === "completed" || nextValue >= existing.targetValue;

    await db
      .update(learningGoals)
      .set({
        title:
          body?.title !== undefined && String(body.title).trim()
            ? String(body.title).trim().slice(0, 80)
            : existing.title,
        currentValue: isCompleted
          ? Math.max(nextValue, existing.targetValue)
          : nextValue,
        status:
          body?.status === "archived"
            ? "archived"
            : isCompleted
            ? "completed"
            : "active",
        completedAt: isCompleted ? existing.completedAt ?? new Date() : null,
      })
      .where(eq(learningGoals.id, id));

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to update goal" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const profile = await ensureProfileSeeded();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!Number.isFinite(id)) {
      return Response.json({ error: "Goal id is required." }, { status: 400 });
    }

    await db
      .delete(learningGoals)
      .where(
        and(eq(learningGoals.id, id), eq(learningGoals.profileId, profile.id))
      );

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to delete goal" },
      { status: 400 }
    );
  }
}
