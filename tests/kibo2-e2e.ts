/**
 * KIBO 2.0 live API tests. Run against a running server:
 *   E2E_BASE_URL=http://127.0.0.1:3099 tsx tests/kibo2-e2e.ts seed    (phase 1)
 *   E2E_BASE_URL=http://127.0.0.1:3099 tsx tests/kibo2-e2e.ts verify  (phase 2, after restart)
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3099";
const PHASE = process.argv[2] || "seed";
const STATE_FILE = "/tmp/kibo2-e2e-state.json";

type Json = Record<string, any>;

async function call(path: string, init?: { method?: string; body?: unknown }): Promise<{ status: number; ok: boolean; data: Json }> {
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  return { status: res.status, ok: res.ok, data };
}

async function seed() {
  console.log("1. Brain snapshot loads with world & empty memory");
  const brain0 = await call("/api/brain");
  assert.equal(brain0.status, 200);
  assert.equal(brain0.data.brain.topics.length, 0);
  const locs = brain0.data.brain.world.locations as Json[];
  assert.ok(locs.find((l) => l.id === "sanctuary")?.unlocked, "sanctuary is open");
  assert.equal(locs.find((l) => l.id === "garden")?.unlocked, false, "garden starts locked");

  console.log("2. Study session creates a topic with a revision schedule");
  const study = await call("/api/study", {
    method: "POST",
    body: { subjectName: "Mathematics", topic: "Derivatives", durationMinutes: 25, focusRating: 5, mode: "timer" },
  });
  assert.equal(study.status, 200, JSON.stringify(study.data));
  const t1 = study.data.brain.topics.find((t: Json) => t.name === "Derivatives");
  assert.ok(t1, "topic created from study session");
  assert.ok(t1.nextReviewAt, "first revision scheduled");
  assert.equal(t1.repetitions, 1);
  assert.equal(study.data.brain.reviewHistory[0].source, "study");
  assert.equal(study.data.brain.reviewHistory[0].topicName, "Derivatives");
  const studyPoints = study.data.snapshot.profile.points;
  assert.ok(studyPoints > 0);

  console.log("3. Topic validation: duplicate, unknown subject, empty name");
  const dup = await call("/api/brain/topics", { method: "POST", body: { subjectName: "Mathematics", name: "Derivatives" } });
  assert.equal(dup.status, 409);
  const badSubject = await call("/api/brain/topics", { method: "POST", body: { subjectName: "Astrology", name: "Zodiac" } });
  assert.equal(badSubject.status, 400);
  const empty = await call("/api/brain/topics", { method: "POST", body: { subjectName: "Mathematics", name: "   " } });
  assert.equal(empty.status, 400);
  const created = await call("/api/brain/topics", { method: "POST", body: { subjectName: "Biology", name: "Mitosis" } });
  assert.equal(created.status, 200);
  const mitosis = created.data.brain.topics.find((t: Json) => t.name === "Mitosis");
  assert.equal(mitosis.status, "new");
  assert.equal(mitosis.nextReviewAt, null, "new topics are not scheduled until first recall");

  console.log("4. Self-rating (student-controlled understanding)");
  const rated = await call("/api/brain/topics", { method: "PATCH", body: { id: t1.id, selfRating: 5 } });
  assert.equal(rated.status, 200);
  const t1Rated = rated.data.brain.topics.find((t: Json) => t.id === t1.id);
  assert.equal(t1Rated.selfRating, 5);
  assert.ok(t1Rated.effectiveMastery >= t1Rated.mastery, "self-rating blends into effective mastery");
  const badRating = await call("/api/brain/topics", { method: "PATCH", body: { id: t1.id, selfRating: 9 } });
  assert.equal(badRating.status, 400);

  console.log("5. Revision: outcomes validated, schedule moves forward, history grows");
  const badOutcome = await call("/api/brain/review", { method: "POST", body: { topicId: t1.id, outcome: "meh" } });
  assert.equal(badOutcome.status, 400);
  const before = new Date(t1.nextReviewAt).getTime();
  const review = await call("/api/brain/review", { method: "POST", body: { topicId: t1.id, outcome: "easy" } });
  assert.equal(review.status, 200);
  const t1After = review.data.brain.topics.find((t: Json) => t.id === t1.id);
  assert.ok(new Date(t1After.nextReviewAt).getTime() >= before, "easy recall never shortens the schedule");
  assert.equal(review.data.brain.reviewHistory[0].source, "revision");
  const missingTopic = await call("/api/brain/review", { method: "POST", body: { topicId: 999999, outcome: "good" } });
  assert.equal(missingTopic.status, 404);

  console.log("6. World: locked items are refused, unlocked items can be customised");
  const lockedLoc = await call("/api/brain/world", { method: "PATCH", body: { currentLocation: "garden" } });
  assert.equal(lockedLoc.status, 403);
  const lockedAcc = await call("/api/brain/world", { method: "PATCH", body: { equippedAccessory: "star_hat" } });
  assert.equal(lockedAcc.status, 403);
  const badColor = await call("/api/brain/world", { method: "PATCH", body: { scarfColor: "#000000" } });
  assert.equal(badColor.status, 400);
  const openLib = await call("/api/brain/world", { method: "PATCH", body: { currentLocation: "library" } });
  assert.equal(openLib.status, 200);
  assert.equal(openLib.data.brain.world.currentLocation, "library", "library opened by first study session");
  const color = await call("/api/brain/world", { method: "PATCH", body: { scarfColor: "#3A7D5C" } });
  assert.equal(color.data.brain.world.scarfColor, "#3A7D5C");

  console.log("7. Boss battle: answer key stays server-side; invalid input refused");

  const astro = await call("/api/brain/battles", { method: "POST", body: { subjectName: "Mathematics", kind: "bogus" } });
  assert.equal(astro.status, 400);
  const start = await call("/api/brain/battles", { method: "POST", body: { subjectName: "Mathematics", kind: "subject_boss" } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  const battle0 = start.data.battle;
  const resumed = await call("/api/brain/battles", { method: "POST", body: { subjectName: "Biology" } });
  assert.equal(resumed.data.battle.id, battle0.id, "an open battle is resumed, never duplicated");
  assert.equal(battle0.totalQuestions, 5);
  assert.equal(battle0.status, "active");
  assert.ok(battle0.currentQuestion.options.length === 4);
  assert.ok(!JSON.stringify(start.data).includes("answerIndex"), "answer key never leaks to the client");

  const badChoice = await call(`/api/brain/battles/${battle0.id}`, { method: "POST", body: { action: "answer", choice: 7 } });
  assert.equal(badChoice.status, 400);
  const badAction = await call(`/api/brain/battles/${battle0.id}`, { method: "POST", body: { action: "cheat" } });
  assert.equal(badAction.status, 400);
  const simpler = await call(`/api/brain/battles/${battle0.id}`, { method: "POST", body: { action: "simpler" } });
  assert.equal(simpler.status, 200);
  assert.ok(simpler.data.simpler.length > 10, "simpler explanation available on request");

  console.log("8. Play the battle to completion through the real state machine");
  let last: Json = {};
  let sawHint = false;
  for (let i = 0; i < 20; i++) {
    const current = await call(`/api/brain/battles/${battle0.id}`);
    if (current.data.battle.status !== "active") break;
    const r = await call(`/api/brain/battles/${battle0.id}`, {
      method: "POST",
      body: { action: "answer", choice: 0, usedSimpler: i === 1 },
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    if (r.data.result.hint) sawHint = true;
    last = r.data;
    if (r.data.battle.status !== "active") break;
  }
  assert.notEqual(last.battle?.status, "active", "battle reached an outcome");
  assert.ok(
    sawHint || last.battle.review.every((r: Json) => r.correct),
    "a wrong answer must be met with a hint"
  );
  assert.ok(last.battle.xpAwarded > 0, "XP awarded");
  assert.ok(last.battle.pointsAwarded > 0, "points awarded");
  assert.ok(last.snapshot, "companion snapshot returned on completion");
  assert.ok(
    last.snapshot.profile.points >= studyPoints + last.battle.pointsAwarded,
    "battle points credited to the companion balance"
  );
  // A won battle reviews all five questions; an early defeat reviews only the questions reached.
  if (last.battle.status === "won") {
    assert.equal(last.battle.review.length, 5, "a victory reviews every question");
  } else {
    assert.ok(last.battle.review.length >= 1 && last.battle.review.length <= 5, "defeat reviews reached questions");
    assert.ok(last.battle.playerHp === 0 || last.battle.correctCount / 5 < 0.6, "defeat follows HP loss or low accuracy");
  }
  assert.ok(last.battle.review.every((r: Json) => r.explanation.length > 0));

  console.log("9. Finished battles cannot be answered again (no double rewards)");
  const again = await call(`/api/brain/battles/${battle0.id}`, { method: "POST", body: { action: "answer", choice: 0 } });
  assert.equal(again.status, 409);
  const pointsNow = (await call("/api/companion")).data.profile.points;
  const again2 = await call(`/api/brain/battles/${battle0.id}`, { method: "POST", body: { action: "answer", choice: 1 } });
  assert.equal(again2.status, 409);
  assert.equal((await call("/api/companion")).data.profile.points, pointsNow, "points unchanged by replays");

  console.log("10. Boss outcome is reflected in achievements, missions and learning memory");
  const companion = await call("/api/companion");
  const achCodes = new Set((companion.data.achievements as Json[]).map((a) => a.code));
  if (last.battle.status === "won") {
    assert.ok(achCodes.has("first_boss"), "winning unlocks first_boss");
    const boss = companion.data.todayMissions.find((m: Json) => m.missionKey === "boss_challenge");
    if (boss) assert.equal(boss.status, "completed", "boss mission completed by winning");
    const brainNow = (await call("/api/brain")).data.brain;
    assert.ok(brainNow.world.locations.find((l: Json) => l.id === "study_hall")?.unlocked, "Boss Hall opens after a victory");
  } else {
    assert.ok(!achCodes.has("first_boss"), "losing does not award first_boss");
  }
  const brainAfter = (await call("/api/brain")).data.brain;
  assert.ok(brainAfter.battles.some((b: Json) => b.id === battle0.id && b.status !== "active"), "battle in challenge history");
  const topicsTouched = brainAfter.topics.filter((t: Json) => t.lastReviewedAt).length;
  assert.ok(topicsTouched >= 1, "battle answers update topic memory");

  console.log("11. Persistence snapshot saved for restart verification");
  const state = {
    battleId: battle0.id,
    battleStatus: last.battle.status,
    battleXp: last.battle.xpAwarded,
    topicCount: brainAfter.topics.length,
    reviewHistoryCount: brainAfter.reviewHistory.length,
    points: (await call("/api/companion")).data.profile.points,
    currentLocation: brainAfter.world.currentLocation,
    scarfColor: brainAfter.world.scarfColor,
    derivativesNextReview: t1After.nextReviewAt,
  };
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  console.log("SEED PHASE PASSED", state);
}

async function verify() {
  const state = JSON.parse(readFileSync(STATE_FILE, "utf8"));
  console.log("A. Data survived a server restart");
  const brain = (await call("/api/brain")).data.brain;
  assert.equal(brain.topics.length, state.topicCount);
  assert.equal(brain.reviewHistory.length >= 1, true);
  assert.equal(brain.world.currentLocation, state.currentLocation);
  assert.equal(brain.world.scarfColor, state.scarfColor);
  const battle = await call(`/api/brain/battles/${state.battleId}`);
  assert.equal(battle.status, 200);
  assert.equal(battle.data.battle.status, state.battleStatus, "finished battle still finished");
  assert.equal(battle.data.battle.xpAwarded, state.battleXp);
  assert.equal((await call("/api/companion")).data.profile.points, state.points, "points persisted exactly");
  const derivatives = brain.topics.find((t: Json) => t.name === "Derivatives");
  assert.ok(derivatives?.nextReviewAt, "spaced-repetition schedule persisted");

  console.log("B. Home dashboard data is consistent with the companion state");
  const companion = (await call("/api/companion")).data;
  assert.equal(companion.intelligence.totalSessions >= 1, true);
  assert.ok(Array.isArray(brain.recommendations) && brain.recommendations.length > 0);
  assert.ok(brain.milestones.find((m: Json) => m.id === "first-session")?.achieved);

  console.log("VERIFY PHASE PASSED");
}

(async () => {
  try {
    if (PHASE === "verify") await verify();
    else await seed();
  } catch (err) {
    console.error(`KIBO 2.0 E2E ${PHASE} FAILED:`, err);
    process.exit(1);
  }
})();
