import { NextRequest } from "next/server";
import { performPetInteraction } from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || typeof body.action !== "string") {
      return Response.json({ error: "Missing interaction action" }, { status: 400 });
    }
    const result = await performPetInteraction(body);
    return Response.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Interaction could not be completed";
    return Response.json({ error: message }, { status: 400 });
  }
}
