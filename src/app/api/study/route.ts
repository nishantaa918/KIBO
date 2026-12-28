import { NextRequest } from "next/server";
import { registerStudyTopic, getBrainSnapshot } from "@/lib/kibo2/brain-service";
import { HttpError, errorResponse } from "@/lib/kibo2/validation";
import { recordStudySession } from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const durationMinutes = Number(body?.durationMinutes);
    const focusRating = Number(body?.focusRating ?? 4);

    if (!Number.isFinite(durationMinutes) || durationMinutes < 1) {
      return Response.json(
        { error: "Study duration must be at least 1 minute." },
        { status: 400 }
      );
    }

    const result = await recordStudySession({
      subjectId: body?.subjectId ? Number(body.subjectId) : null,
      subjectName: body?.subjectName,
      goalId: body?.goalId ? Number(body.goalId) : null,
      topic: body?.topic,
      notes: body?.notes,
      durationMinutes,
      focusRating: Number.isFinite(focusRating) ? focusRating : 4,
      mode: body?.mode === "manual" ? "manual" : "timer",
    });

    // KIBO 2.0: every topic studied enters long-term memory and gets a revision schedule.
    await registerStudyTopic({
      subjectName: result.session.subjectName,
      topic: typeof body?.topic === "string" ? body.topic : "",
      durationMinutes,
      focusRating: Number.isFinite(focusRating) ? focusRating : 4,
    });
    const brain = await getBrainSnapshot();

    return Response.json({ ...result, brain });
  } catch (err) {
    if (err instanceof HttpError) return errorResponse(err, err.message);
    return errorResponse(err, "Failed to record study session");
  }
}
