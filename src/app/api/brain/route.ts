import { getBrainSnapshot } from "@/lib/kibo2/brain-service";
import { errorResponse } from "@/lib/kibo2/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ brain: await getBrainSnapshot() });
  } catch (err) {
    return errorResponse(err, "Could not load KIBO's learning memory.");
  }
}
