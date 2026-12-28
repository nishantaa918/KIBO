import { NextRequest } from "next/server";
import { reviewTopic } from "@/lib/kibo2/brain-service";
import {
  errorResponse,
  readJsonObject,
  requireEnum,
  requireInt,
} from "@/lib/kibo2/validation";
import { REVIEW_OUTCOMES } from "@/lib/kibo2/study-brain";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await readJsonObject(req);
    const topicId = requireInt(body.topicId, "Topic id", 1, 2_147_483_647);
    const outcome = requireEnum(body.outcome, "Outcome", REVIEW_OUTCOMES);
    return Response.json({ brain: await reviewTopic(topicId, outcome) });
  } catch (err) {
    return errorResponse(err, "Could not record revision.");
  }
}
