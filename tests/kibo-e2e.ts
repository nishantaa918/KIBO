import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3099";

async function jsonReq(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json();
  return { status: res.status, ok: res.ok, data };
}

async function run() {
  console.log("1. Checking /api/health & initial SSR HTML...");
  const health = await jsonReq("/api/health");
  assert.equal(health.ok, true);
  assert.equal(health.data.ok, true);

  const htmlRes = await fetch(`${BASE}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Kibo/);

  console.log("2. Checking initial /api/companion snapshot (zero fabricated sessions)...");
  const initial = await jsonReq("/api/companion");
  assert.equal(initial.ok, true);
  assert.equal(initial.data.sessions.length, 0);
  assert.equal(initial.data.intelligence.totalSessions, 0);
  assert.equal(initial.data.todayMissions.length, 3);
  const startingPoints = initial.data.profile.points;
  assert.ok(startingPoints >= 100);

  console.log("3. Testing Memory, Environment & Theme persistence...");
  const patched = await jsonReq("/api/companion", {
    method: "PATCH",
    body: JSON.stringify({
      nickname: "Jordan",
      theme: "dark",
      environmentState: { weather: "rain", season: "autumn" },
      notificationSettings: { quietHoursEnabled: false },
    }),
  });
  assert.equal(patched.ok, true);
  console.log("PATCH response profile:", JSON.stringify(patched.data.profile));
  assert.equal(patched.data.profile.nickname, "Jordan");
  assert.equal(patched.data.profile.theme, "dark");
  assert.equal(patched.data.profile.environmentState.weather, "rain");
  assert.equal(patched.data.profile.environmentState.season, "autumn");

  console.log("4. Testing Pet interactions, Sleep/Wake, Treats, and Decor...");
  const petRes = await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "pet" }),
  });
  assert.equal(petRes.ok, true);
  assert.ok(petRes.data.snapshot.personality.friendliness > initial.data.personality.friendliness);

  const sleepRes = await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "sleep" }),
  });
  assert.equal(sleepRes.ok, true);
  assert.equal(sleepRes.data.snapshot.profile.isSleeping, true);

  const wakeRes = await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "wake" }),
  });
  assert.equal(wakeRes.ok, true);
  assert.equal(wakeRes.data.snapshot.profile.isSleeping, false);
  const wakeAchCodes = new Set(
    wakeRes.data.snapshot.achievements.map((a: { code: string }) => a.code)
  );
  assert.ok(wakeAchCodes.has("dream_keeper"));

  // Feed 3 treats (buy 1 extra honey_biscuit first if needed)
  await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "feed_treat", treatId: "honey_biscuit" }),
  });
  await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "feed_treat", treatId: "honey_biscuit" }),
  });
  const feed3 = await jsonReq("/api/companion/interact", {
    method: "POST",
    body: JSON.stringify({ action: "feed_treat", treatId: "matcha_mochi" }),
  });
  assert.equal(feed3.ok, true);
  const treatAch = new Set(
    feed3.data.snapshot.achievements.map((a: { code: string }) => a.code)
  );
  assert.ok(treatAch.has("treat_friend"));

  console.log("5. Creating Learning Goal & Recording Study Session...");
  const mathSubject = feed3.data.snapshot.subjects.find(
    (s: { name: string }) => s.name === "Mathematics"
  );
  assert.ok(mathSubject);

  const goalRes = await jsonReq("/api/goals", {
    method: "POST",
    body: JSON.stringify({
      title: "Finish Derivatives Review",
      subjectId: mathSubject.id,
      targetType: "minutes",
      targetValue: 25,
    }),
  });
  assert.equal(goalRes.ok, true);
  const createdGoal = goalRes.data.snapshot.goals[0];
  assert.equal(createdGoal.title, "Finish Derivatives Review");

  const studyRes = await jsonReq("/api/study", {
    method: "POST",
    body: JSON.stringify({
      subjectId: mathSubject.id,
      subjectName: mathSubject.name,
      goalId: createdGoal.id,
      topic: "Chain Rule",
      durationMinutes: 25,
      focusRating: 5,
      mode: "timer",
    }),
  });
  assert.equal(studyRes.ok, true);
  assert.equal(studyRes.data.snapshot.profile.currentStreak, 1);
  assert.equal(studyRes.data.snapshot.intelligence.totalSessions, 1);
  assert.equal(studyRes.data.snapshot.intelligence.weeklyMinutes, 25);
  assert.equal(studyRes.data.snapshot.goals[0].status, "completed");

  const studyAch = new Set(
    studyRes.data.snapshot.achievements.map((a: { code: string }) => a.code)
  );
  assert.ok(studyAch.has("first_study"));
  assert.ok(studyAch.has("deep_focus_25"));
  assert.ok(studyAch.has("goal_crusher"));

  console.log("6. Testing Anti-Duplicate Reward Claim Protection (Missions, Goals, Games)...");
  const completedMission = studyRes.data.snapshot.todayMissions.find(
    (m: { status: string; rewardClaimed: boolean }) =>
      m.status === "completed" && !m.rewardClaimed
  );
  assert.ok(completedMission, "Expected at least one completed mission ready to claim");

  const claim1 = await jsonReq("/api/missions/claim", {
    method: "POST",
    body: JSON.stringify({ missionId: completedMission.id }),
  });
  assert.equal(claim1.ok, true);
  const ptsAfterMission = claim1.data.snapshot.profile.points;

  const claim2 = await jsonReq("/api/missions/claim", {
    method: "POST",
    body: JSON.stringify({ missionId: completedMission.id }),
  });
  assert.equal(claim2.ok, false);
  assert.equal(claim2.status, 400);

  // Goal completion bonus anti-duplicate
  const goalBonus1 = await jsonReq("/api/goals", {
    method: "POST",
    body: JSON.stringify({ intent: "claim_bonus", goalId: createdGoal.id }),
  });
  assert.equal(goalBonus1.ok, true);
  assert.equal(goalBonus1.data.snapshot.profile.points, ptsAfterMission + 50);

  const goalBonus2 = await jsonReq("/api/goals", {
    method: "POST",
    body: JSON.stringify({ intent: "claim_bonus", goalId: createdGoal.id }),
  });
  assert.equal(goalBonus2.ok, false);
  assert.equal(goalBonus2.status, 400);

  // Cognitive Game token anti-duplicate & forged token check
  const forgedGame = await jsonReq("/api/games", {
    method: "POST",
    body: JSON.stringify({
      intent: "complete",
      sessionToken: "forged.token.123.456.789",
      gameType: "math",
      difficulty: "medium",
      score: 999,
      accuracy: 100,
      durationSeconds: 10,
    }),
  });
  assert.equal(forgedGame.ok, false);
  assert.equal(forgedGame.status, 400);

  const startGame = await jsonReq("/api/games", {
    method: "POST",
    body: JSON.stringify({
      intent: "start",
      gameType: "pattern",
      difficulty: "medium",
    }),
  });
  assert.equal(startGame.ok, true);
  const gameToken = startGame.data.sessionToken;

  const completeGame1 = await jsonReq("/api/games", {
    method: "POST",
    body: JSON.stringify({
      intent: "complete",
      sessionToken: gameToken,
      gameType: "pattern",
      difficulty: "medium",
      score: 410,
      accuracy: 80,
      durationSeconds: 22,
    }),
  });
  assert.equal(completeGame1.ok, true);
  const gameAch = new Set(
    completeGame1.data.snapshot.achievements.map((a: { code: string }) => a.code)
  );
  assert.ok(gameAch.has("game_spark"));

  const completeGame2 = await jsonReq("/api/games", {
    method: "POST",
    body: JSON.stringify({
      intent: "complete",
      sessionToken: gameToken,
      gameType: "pattern",
      difficulty: "medium",
      score: 410,
      accuracy: 80,
      durationSeconds: 22,
    }),
  });
  assert.equal(completeGame2.ok, false);
  assert.equal(completeGame2.status, 400);

  console.log("7. Verifying full reload persistence via fresh GET /api/companion...");
  const reloaded = await jsonReq("/api/companion");
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.data.profile.nickname, "Jordan");
  assert.equal(reloaded.data.profile.theme, "dark");
  assert.equal(reloaded.data.sessions.length, 1);
  assert.equal(reloaded.data.gameRecords.length, 1);
  assert.ok(reloaded.data.achievements.length >= 5);

  console.log("ALL E2E ASSERTIONS PASSED!");
}

run().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
