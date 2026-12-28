import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import {
  ensureProfileSeeded,
  getFullCompanionSnapshot,
} from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const profile = await ensureProfileSeeded();
    const body = await req.json();
    const name = String(body?.name ?? "").trim().slice(0, 40);
    if (!name) {
      return Response.json({ error: "Subject name is required." }, { status: 400 });
    }

    await db.insert(subjects).values({
      profileId: profile.id,
      name,
      color: String(body?.color ?? "#3A7D5C"),
      icon: String(body?.icon ?? "book"),
      weeklyTargetMinutes: Math.max(
        15,
        Math.min(600, Number(body?.weeklyTargetMinutes ?? 90))
      ),
      isActive: true,
    });

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to create subject" },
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
      return Response.json({ error: "Subject id is required." }, { status: 400 });
    }

    const updates: Partial<typeof subjects.$inferInsert> = {};
    if (body?.name !== undefined && String(body.name).trim()) {
      updates.name = String(body.name).trim().slice(0, 40);
    }
    if (body?.color !== undefined) {
      updates.color = String(body.color);
    }
    if (body?.weeklyTargetMinutes !== undefined) {
      updates.weeklyTargetMinutes = Math.max(
        15,
        Math.min(600, Number(body.weeklyTargetMinutes))
      );
    }
    if (body?.isActive !== undefined) {
      updates.isActive = Boolean(body.isActive);
    }

    await db
      .update(subjects)
      .set(updates)
      .where(and(eq(subjects.id, id), eq(subjects.profileId, profile.id)));

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to update subject" },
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
      return Response.json({ error: "Subject id is required." }, { status: 400 });
    }

    await db
      .delete(subjects)
      .where(and(eq(subjects.id, id), eq(subjects.profileId, profile.id)));

    const snapshot = await getFullCompanionSnapshot();
    return Response.json({ snapshot });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to remove subject" },
      { status: 400 }
    );
  }
}
