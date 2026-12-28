import { NextRequest } from "next/server";
import {
  answerBattle,
  getBattleView,
  getSimplerExplanation,
} from "@/lib/kibo2/brain-service";
import {
  HttpError,
  errorResponse,
  readJsonObject,
  requireEnum,
  requireInt,
} from "@/lib/kibo2/validation";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(ctx: RouteContext): Promise<number> {
  const { id } = await ctx.params;
  return requireInt(id, "Battle id", 1, 2_147_483_647);
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  try {
    const battleId = await parseId(ctx);
    return Response.json({ battle: await getBattleView(battleId) });
  } catch (err) {
    return errorResponse(err, "Could not load the battle.");
  }
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  try {
    const battleId = await parseId(ctx);
    const body = await readJsonObject(req);
    const action = requireEnum(body.action, "Action", ["answer", "simpler"] as const);

    if (action === "simpler") {
      return Response.json(await getSimplerExplanation(battleId));
    }

    const choice = requireInt(body.choice, "Choice", 0, 3);
    if (body.usedSimpler !== undefined && typeof body.usedSimpler !== "boolean") {
      throw new HttpError(400, "usedSimpler must be true or false.");
    }
    const outcome = await answerBattle(battleId, {
      choice,
      usedSimpler: body.usedSimpler === true,
    });
    return Response.json(outcome);
  } catch (err) {
    return errorResponse(err, "Could not submit the answer.");
  }
}
