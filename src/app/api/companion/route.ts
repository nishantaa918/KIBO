import { NextRequest } from "next/server";
import {
  getFullCompanionSnapshot,
  updateCompanionSettings,
} from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getFullCompanionSnapshot();
    return Response.json(snapshot);
  } catch (err) {
    console.error("GET /api/companion failed:", err);
    return Response.json(
      { error: "Failed to load companion state" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    console.info("PATCH /api/companion received fields:", Object.keys(body ?? {}));
    const snapshot = await updateCompanionSettings(body ?? {});
    return Response.json(snapshot);
  } catch (err) {
    console.error("PATCH /api/companion failed:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to update settings" },
      { status: 400 }
    );
  }
}
