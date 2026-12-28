import { NextRequest } from "next/server";
import { startBattle } from "@/lib/kibo2/brain-service";
import {
  errorResponse,
  readJsonObject,
  requireEnum,
  requireString,
} from "@/lib/kibo2/validation";

export const dynamic = "force-dynamic";

const KINDS = ["subject_boss", "revision_drill"] as const;

export async function POST(req: NextRequest) {
  try {
    const body = await readJsonObject(req);
    const subjectName = requireString(body.subjectName, "Subject", 40);
    const kind = requireEnum(body.kind ?? "subject_boss", "Battle kind", KINDS);
    const result = await startBattle({ subjectName, kind });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err, "Could not start the boss battle.");
  }
}
