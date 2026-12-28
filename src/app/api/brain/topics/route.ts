import { NextRequest } from "next/server";
import {
  createTopic,
  deleteTopic,
  setTopicSelfRating,
} from "@/lib/kibo2/brain-service";
import {
  errorResponse,
  readJsonObject,
  requireInt,
  requireString,
} from "@/lib/kibo2/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await readJsonObject(req);
    const subjectName = requireString(body.subjectName, "Subject", 40);
    const name = requireString(body.name, "Topic name", 120);
    return Response.json({ brain: await createTopic({ subjectName, name }) });
  } catch (err) {
    return errorResponse(err, "Could not create topic.");
  }
}

/** Student-controlled understanding indicator (0 clears it, 1-5 sets it). */
export async function PATCH(req: NextRequest) {
  try {
    const body = await readJsonObject(req);
    const id = requireInt(body.id, "Topic id", 1, 2_147_483_647);
    const selfRating = requireInt(body.selfRating, "Understanding rating", 0, 5);
    return Response.json({ brain: await setTopicSelfRating(id, selfRating) });
  } catch (err) {
    return errorResponse(err, "Could not update understanding.");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = requireInt(searchParams.get("id"), "Topic id", 1, 2_147_483_647);
    return Response.json({ brain: await deleteTopic(id) });
  } catch (err) {
    return errorResponse(err, "Could not remove topic.");
  }
}
