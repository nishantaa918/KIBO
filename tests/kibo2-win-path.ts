/**
 * Winning-path test for KIBO 2.0 boss battles. Reads the server-side answer key
 * straight from PostgreSQL (the API never exposes it), answers correctly, and
 * checks the rewards, achievements, world unlocks, missions and idempotency.
 *   E2E_BASE_URL=http://127.0.0.1:3099 tsx tests/kibo2-win-path.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3099";
const DB = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

type Json = Record<string, any>;

async function call(path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, data: ((await res.json().catch(() => ({}))) as Json) };
}

/** Returns the answer index for each question of a battle, straight from the database. */
function answerKey(battleId: number): number[] {
  const sql = `select json_agg(q->>'answerIndex' order by ord) from boss_battles, jsonb_array_elements(questions) with ordinality as t(q, ord) where id = ${battleId};`;
  const out = execFileSync("psql", [DB, "-t", "-A", "-c", sql], { encoding: "utf8" }).trim();
  return (JSON.parse(out) as string[]).map((v) => Number(v));
}

(async () => {
  try {
    console.log("1. Revision drill is refused while nothing is due");
    const drill = await call("/api/brain/battles", {
      method: "POST",
      body: { subjectName: "Mathematics", kind: "revision_drill" },
    });
    assert.equal(drill.status, 400, "no due topics means no drill");

    console.log("2. Subject boss: win by answering with the database answer key");
    const start = await call("/api/brain/battles", { method: "POST", body: { subjectName: "Mathematics", kind: "subject_boss" } });
    assert.equal(start.status, 200);
    const battleId: number = start.data.battle.id;
    const key = answerKey(battleId);
    assert.equal(key.length, 5, "five answer keys exist server-side");

    const before = (await call("/api/companion")).data;
    const pointsBefore = before.profile.points;
    const xpBefore = before.profile.xp + before.profile.level * 1000;

    let last: Json = start.data;
    for (let i = 0; i < 5; i++) {
      const r = await call(`/api/brain/battles/${battleId}`, {
        method: "POST",
        body: { action: "answer", choice: key[i] },
      });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.equal(r.data.result.correct, true, `question ${i + 1} answered correctly`);
      last = r.data;
    }
    assert.equal(last.battle.status, "won", "five correct answers win the battle");
    assert.equal(last.battle.correctCount, 5);
    assert.equal(last.battle.bossHp, 0, "guardian is defeated");
    assert.equal(last.battle.review.length, 5);
    assert.ok(last.battle.xpAwarded >= 30 + 10 + 30 + 40, "victory XP includes base, difficulty, correct and win bonuses");

    console.log("3. Rewards credited exactly once and reflected in the companion");
    const after = last.snapshot.profile;
    assert.ok(after.points >= pointsBefore + last.battle.pointsAwarded, "points credited for the victory");
    const xpAfter = after.xp + after.level * 1000;
    assert.ok(xpAfter > xpBefore, "XP increased");

    console.log("4. Achievements, world and missions react to the victory");
    const companion = (await call("/api/companion")).data;
    const codes = new Set((companion.achievements as Json[]).map((a) => a.code));
    assert.ok(codes.has("first_boss"), "first_boss achievement unlocked");
    const brain = (await call("/api/brain")).data.brain;
    assert.ok(brain.world.locations.find((l: Json) => l.id === "study_hall")?.unlocked, "Boss Hall unlocked");
    assert.ok(brain.world.accessories.find((a: Json) => a.id === "scholar_scarf")?.unlocked, "Scholar's Scarf earned");
    const mission = companion.todayMissions.find((m: Json) => m.missionKey === "boss_challenge");
    if (mission) assert.equal(mission.status, "completed", "boss mission completed");
    assert.ok(brain.battles.find((b: Json) => b.id === battleId)?.status === "won", "history shows the victory");

    console.log("5. Accessory can now be worn and persisted");
    const wear = await call("/api/brain/world", { method: "PATCH", body: { equippedAccessory: "scholar_scarf" } });
    assert.equal(wear.status, 200);
    assert.equal(wear.data.brain.world.equippedAccessory, "scholar_scarf");

    console.log("6. Finished battle cannot be replayed for more rewards");
    const replay = await call(`/api/brain/battles/${battleId}`, { method: "POST", body: { action: "answer", choice: 0 } });
    assert.equal(replay.status, 409);
    const pointsFinal = (await call("/api/companion")).data.profile.points;
    assert.equal(pointsFinal, after.points, "replay did not change points");

    console.log("WIN PATH PASSED");
  } catch (err) {
    console.error("KIBO 2.0 WIN PATH FAILED:", err);
    process.exit(1);
  }
})();
