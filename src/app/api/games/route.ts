import { NextRequest } from "next/server";
import {
  completeMiniGameRound,
  createSignedGameToken,
} from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

const VALID_GAMES = new Set(["memory", "pattern", "math", "vocab"]);
const VALID_DIFFS = new Set(["easy", "medium", "hard"]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const gameType = String(body?.gameType ?? "");
    const difficulty = String(body?.difficulty ?? "easy");

    if (!VALID_GAMES.has(gameType) || !VALID_DIFFS.has(difficulty)) {
      return Response.json(
        { error: "Invalid gameType or difficulty." },
        { status: 400 }
      );
    }

    if (body?.intent === "start") {
      const sessionToken = createSignedGameToken(gameType, difficulty);
      return Response.json({ sessionToken });
    }

    if (body?.intent === "complete") {
      const sessionToken = String(body?.sessionToken ?? "");
      if (!sessionToken) {
        return Response.json(
          { error: "Missing game session token." },
          { status: 400 }
        );
      }

      const result = await completeMiniGameRound({
        sessionToken,
        gameType: gameType as "memory" | "pattern" | "math" | "vocab",
        difficulty: difficulty as "easy" | "medium" | "hard",
        score: Number(body?.score ?? 0),
        accuracy: Number(body?.accuracy ?? 100),
        durationSeconds: Number(body?.durationSeconds ?? 30),
      });

      return Response.json(result);
    }

    return Response.json({ error: "Unsupported intent." }, { status: 400 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Game request failed" },
      { status: 400 }
    );
  }
}
