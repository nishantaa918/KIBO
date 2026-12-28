import { NextRequest } from "next/server";
import { claimDailyMissionReward } from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const missionId = Number(body?.missionId);
    if (!Number.isFinite(missionId)) {
      return Response.json({ error: "Invalid missionId" }, { status: 400 });
    }
    const result = await claimDailyMissionReward(missionId);
    return Response.json(result);
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not claim mission reward",
      },
      { status: 400 }
    );
  }
}
