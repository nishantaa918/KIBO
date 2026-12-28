import { NextRequest } from "next/server";
import { updateWorld } from "@/lib/kibo2/brain-service";
import { errorResponse, readJsonObject } from "@/lib/kibo2/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  try {
    const body = await readJsonObject(req);
    const input: {
      currentLocation?: string;
      equippedAccessory?: string | null;
      scarfColor?: string;
    } = {};
    if (typeof body.currentLocation === "string") input.currentLocation = body.currentLocation;
    if (body.equippedAccessory === null || typeof body.equippedAccessory === "string") {
      input.equippedAccessory = body.equippedAccessory;
    }
    if (typeof body.scarfColor === "string") input.scarfColor = body.scarfColor;
    return Response.json({ brain: await updateWorld(input) });
  } catch (err) {
    return errorResponse(err, "Could not update KIBO's world.");
  }
}
