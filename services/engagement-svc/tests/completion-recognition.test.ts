import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { deriveCompletionId, RecognitionGrantSchema } from "@aivo/tutor-surface-protocol";
import { completionEffortStars, RECOGNITION_CATALOG_V1 } from "../src/lib/completion-recognition.js";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;
const tenantId = randomUUID();
let db: any;
let app: FastifyInstance;
let teardown: (() => Promise<void>) | undefined;
let headers: Record<string, string>;
let parentId: string;

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, avatarItems } = await import("@aivo/db");
  const { internalServiceHeaders } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
  headers = internalServiceHeaders({ serviceName: "learning-svc", audience: "engagement-svc" });
  await db.insert(tenants).values({ id: tenantId, name: "Recognition", type: "B2C_FAMILY" });
  const [parent] = await db.insert(users).values({ tenantId, name: "Parent", role: "PARENT", email: `${randomUUID()}@test.local` }).returning();
  parentId = parent.id;
  for (const tier of RECOGNITION_CATALOG_V1.avatarTiers) {
    const existing = await db.execute(sql`SELECT id FROM avatar_items WHERE name = ${tier.avatarItemName}`);
    if (existing.length === 0) await db.insert(avatarItems).values({ name: tier.avatarItemName, category: "accessories", imageUrl: "/avatars/test.png" });
  }
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

async function event(overrides: Record<string, unknown> = {}) {
  const { learners, users } = await import("@aivo/db");
  const [user] = await db.insert(users).values({ tenantId, name: "Learner", role: "LEARNER", email: `${randomUUID()}@test.local` }).returning();
  const [learner] = await db.insert(learners).values({ tenantId, parentId, userId: user.id, name: "Learner", gradeLevel: "3" }).returning();
  const sessionId = randomUUID();
  return {
    tenantId, learnerId: learner.id as string, sessionId,
    completionId: deriveCompletionId(tenantId, learner.id, sessionId),
    masteryStatus: "mastered", mode: "lesson", independentCorrect: 3, supportedSteps: 0,
    graphSkillIds: ["ccss.math.3.nf.a.1"], ...overrides,
  };
}

async function deliver(payload: Record<string, unknown>, channel: "echo" | "drain" = "echo") {
  const response = await app.inject({ method: "POST", url: "/api/engagement/internal/lesson-completed", headers: {
    ...headers, "x-correlation-id": `${channel}:${payload.sessionId}`, "x-idempotency-key": `lesson-completed:${payload.sessionId}`,
  }, payload });
  return { status: response.statusCode, body: response.json() };
}

async function settle(payload: Record<string, unknown>, auth = headers) {
  const response = await app.inject({ method: "POST", url: "/api/engagement/internal/recognition/mastery-settled", headers: auth, payload });
  return { status: response.statusCode, body: response.json() };
}

async function counts(learnerId: string) {
  const [row] = await db.execute(sql`SELECT
    (SELECT count(*)::int FROM learner_recognition_grants WHERE learner_id = ${learnerId}) AS grants,
    (SELECT count(*)::int FROM xp_events WHERE learner_id = ${learnerId}) AS xp,
    (SELECT count(*)::int FROM learner_knowledge_cards WHERE learner_id = ${learnerId}) AS cards,
    (SELECT count(*)::int FROM avatar_inventory WHERE learner_id = ${learnerId}) AS avatars`);
  return { ...row };
}

describe("reviewed recognition catalog and effort policy", () => {
  it("binds eight cards to real canonical graph skills, authored aliases, local assets and seeded items", () => {
    const catalog = JSON.parse(readFileSync(new globalThis.URL("../../../packages/skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8"));
    const skills = new Set(catalog.skills.map((skill: { id: string }) => skill.id));
    const seed = readFileSync(new globalThis.URL("../src/seed-avatar-items.ts", import.meta.url), "utf8");
    assert.equal(RECOGNITION_CATALOG_V1.cards.length, 8);
    for (const card of RECOGNITION_CATALOG_V1.cards) {
      assert.ok(skills.has(card.skillIds[0]), card.skillIds[0]);
      assert.ok(catalog.skills.some((skill: { id: string; source?: string }) => skill.id === card.skillIds[0] && skill.source?.includes(card.skillIds[1])));
      assert.ok(existsSync(new globalThis.URL(`../../../apps/web/public/assets/pad/${card.assetId}.png`, import.meta.url)));
      assert.equal(card.titleKey, `learner.recognition.cards.${card.cardId}.title`);
      assert.equal(card.bodyKey, `learner.recognition.cards.${card.cardId}.body`);
    }
    for (const tier of RECOGNITION_CATALOG_V1.avatarTiers) assert.ok(seed.includes(`name: "${tier.avatarItemName}"`));
  });
  it("never penalizes support and awards zero only when ineligible", () => {
    assert.equal(completionEffortStars(false, 3, 3), 0);
    assert.equal(completionEffortStars(true, 0, 0), 1);
    assert.equal(completionEffortStars(true, 0, 3), 2);
    assert.equal(completionEffortStars(true, 1, 0), 2);
    assert.equal(completionEffortStars(true, 1, 2), 3);
  });
});

describe("transactional completion recognition", { skip: SKIP }, () => {
  it("grants ordinary math mastery stars and one skill card", async () => {
    const input = await event();
    const result = await deliver(input);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const grant = RecognitionGrantSchema.parse(result.body.recognitionGrant);
    assert.equal(grant.effortStars, 3);
    assert.deepEqual(grant.earnedCardIds, ["unit-fractions"]);
    assert.equal(grant.xpAwarded, result.body.rewards.xpAwarded);
    assert.deepEqual(grant.avatarUnlockIds, ["explorer-hat"]);
    assert.deepEqual(await counts(input.learnerId), { grants: 1, xp: 1, cards: 1, avatars: 1 });
  });
  it("gives supported ELA practice effort stars, not a mastery card", async () => {
    const input = await event({ masteryStatus: "practice-completed", independentCorrect: 0, supportedSteps: 3, graphSkillIds: ["ccss.ela.6.ri.2"] });
    const result = await deliver(input);
    assert.equal(result.status, 200);
    assert.equal(result.body.recognitionGrant.effortStars, 2);
    assert.deepEqual(result.body.recognitionGrant.earnedCardIds, []);
    assert.equal((await counts(input.learnerId)).cards, 0);
  });
  it("gives bridge-only, zero-graded homework participation but no card", async () => {
    const input = await event({ mode: "homework", servedRole: "bridge", masteryStatus: "practice-completed", independentCorrect: 0, supportedSteps: 0 });
    const result = await deliver(input);
    assert.equal(result.status, 200);
    assert.equal(result.body.recognitionGrant.effortStars, 1);
    assert.deepEqual(result.body.recognitionGrant.earnedCardIds, []);
  });
  it("does not fabricate mastery for a mastered label without independent work", async () => {
    const result = await deliver(await event({ independentCorrect: 0, supportedSteps: 3 }));
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.recognitionGrant.earnedCardIds, []);
  });
  it("leaves legacy awards without grants or synthetic historical cards", async () => {
    const input = await event();
    const { completionId, ...legacy } = input;
    assert.equal((await deliver(legacy)).body.recognitionGrant, null);
    const replay = await deliver({ ...legacy, completionId });
    assert.equal(replay.body.alreadyAwarded, true);
    assert.equal(replay.body.recognitionGrant, null);
    assert.deepEqual(await counts(input.learnerId), { grants: 0, xp: 1, cards: 0, avatars: 0 });
  });
  for (const order of ["echo-first", "drain-first"]) {
    it(`returns the identical immutable snapshot for ${order} and changed replay evidence`, async () => {
      const input = await event();
      const first = await deliver(input, order === "echo-first" ? "echo" : "drain");
      const replay = await deliver({ ...input, supportedSteps: 50, independentCorrect: 50, graphSkillIds: ["ccss.ela.6.ri.2"] }, order === "echo-first" ? "drain" : "echo");
      assert.equal(first.status, 200);
      assert.equal(replay.status, 200);
      assert.equal(replay.body.alreadyAwarded, true);
      assert.deepEqual(replay.body.recognitionGrant, first.body.recognitionGrant);
      assert.equal((await counts(input.learnerId)).grants, 1);
    });
  }
  it("serializes concurrent deliveries into one grant and XP event", async () => {
    const input = await event();
    const results = await Promise.all([deliver(input), deliver(input)]);
    for (const result of results) assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(results[0]!.body.recognitionGrant, results[1]!.body.recognitionGrant);
    assert.equal(results.filter((result) => result.body.alreadyAwarded === false).length, 1);
    assert.deepEqual(await counts(input.learnerId), { grants: 1, xp: 1, cards: 1, avatars: 1 });
  });
  it("rolls XP, grant, cards and avatar back on a real failure after grant insert; retry succeeds once", async () => {
    const input = await event();
    const name = `recognition_fault_${input.completionId.replace(/-/g, "")}`;
    await db.execute(sql.raw(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.completion_id = '${input.completionId}'::uuid THEN RAISE EXCEPTION 'recognition test fault'; END IF; RETURN NEW; END $$`));
    await db.execute(sql.raw(`CREATE TRIGGER ${name} AFTER INSERT ON learner_recognition_grants FOR EACH ROW EXECUTE FUNCTION ${name}()`));
    try {
      const failed = await deliver(input);
      assert.equal(failed.status, 500);
      assert.deepEqual(await counts(input.learnerId), { grants: 0, xp: 0, cards: 0, avatars: 0 });
    } finally {
      await db.execute(sql.raw(`DROP TRIGGER ${name} ON learner_recognition_grants`));
      await db.execute(sql.raw(`DROP FUNCTION ${name}()`));
    }
    const retry = await deliver(input);
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.alreadyAwarded, false);
    assert.deepEqual((await deliver(input)).body.recognitionGrant, retry.body.recognitionGrant);
    assert.deepEqual(await counts(input.learnerId), { grants: 1, xp: 1, cards: 1, avatars: 1 });
  });
  it("settles mastery idempotently without editing the pending grant snapshot", async () => {
    const input = await event({ masteryStatus: "pending" });
    const first = await deliver(input);
    assert.deepEqual(first.body.recognitionGrant.earnedCardIds, []);
    const settlement = { tenantId, learnerId: input.learnerId, completionId: input.completionId, skillIds: input.graphSkillIds };
    assert.deepEqual((await settle(settlement)).body.earnedCardIds, ["unit-fractions"]);
    assert.deepEqual((await settle(settlement)).body.earnedCardIds, []);
    assert.deepEqual((await deliver(input)).body.recognitionGrant, first.body.recognitionGrant);
    assert.equal((await counts(input.learnerId)).cards, 1);
  });
  it("keeps catalog card and cumulative avatar tier ownership unique across distinct completions", async () => {
    const input = await event();
    for (let index = 0; index < 7; index++) {
      const sessionId = randomUUID();
      const result = await deliver({ ...input, sessionId, completionId: deriveCompletionId(tenantId, input.learnerId, sessionId) });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      if (index > 0) assert.deepEqual(result.body.recognitionGrant.earnedCardIds, []);
    }
    assert.deepEqual(await counts(input.learnerId), { grants: 7, xp: 7, cards: 1, avatars: 3 });
    const rows = await db.execute(sql`SELECT acquisition_source, acquisition_completion_id FROM avatar_inventory WHERE learner_id = ${input.learnerId}`);
    assert.ok(rows.every((row: any) => row.acquisition_source === "recognition_tier" && row.acquisition_completion_id));
  });
  it("requires service auth, valid input and an existing scoped grant for settlements", async () => {
    const input = await event();
    const settlement = { tenantId, learnerId: input.learnerId, completionId: input.completionId, skillIds: [] };
    assert.equal((await settle(settlement, {})).status, 401);
    assert.equal((await settle({ ...settlement, skillIds: "not-an-array" })).status, 400);
    assert.equal((await settle(settlement)).status, 404);
    assert.equal((await deliver({ ...input, completionId: "invalid" })).status, 400);
    assert.equal((await deliver({ ...input, supportedSteps: -1 })).status, 400);
    await deliver(input);
    assert.equal((await settle(settlement)).status, 200);
    const other = await event();
    assert.equal((await settle({ ...settlement, learnerId: other.learnerId })).status, 404);
    assert.equal((await settle({ ...settlement, tenantId: randomUUID() })).status, 400);
  });

  it("awards effort stars without mastery cards for progress, retained_learning, and prerequisite_built", async () => {
    for (const evidenceOutcome of ["progress", "retained_learning", "prerequisite_built"] as const) {
      const input = await event({
        masteryStatus: "practice-completed",
        evidenceOutcome,
        independentCorrect: 2,
        supportedSteps: 0,
      });
      const res = await deliver(input);
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.ok(res.body.recognitionGrant.effortStars >= 2);
      assert.deepEqual(res.body.recognitionGrant.earnedCardIds, []);
      assert.equal((await counts(input.learnerId)).cards, 0);
    }
  });

  it("retracts grants, cards, and sole-source tier unlocks idempotently and excludes retracted stars from future tiers", async () => {
    const input = await event();
    const first = await deliver(input);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.recognitionGrant.earnedCardIds, ["unit-fractions"]);
    assert.deepEqual(first.body.recognitionGrant.avatarUnlockIds, ["explorer-hat"]);
    assert.deepEqual(await counts(input.learnerId), { grants: 1, xp: 1, cards: 1, avatars: 1 });

    // Unauthorized retract is rejected
    const unauth = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/recognition/retract",
      payload: { tenantId, learnerId: input.learnerId, completionIds: [input.completionId], incidentId: "inc-1", reason: "wrong_answer_key" },
    });
    assert.equal(unauth.statusCode, 401);

    // Authorized retract marks grant retracted and removes card + tier unlock
    const retract = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/recognition/retract",
      headers,
      payload: { tenantId, learnerId: input.learnerId, completionIds: [input.completionId], incidentId: "inc-1", reason: "wrong_answer_key" },
    });
    assert.equal(retract.statusCode, 200, retract.body);
    assert.deepEqual(retract.json(), { incidentId: "inc-1", retractedCount: 1, alreadyRetractedCount: 0 });
    assert.deepEqual(await counts(input.learnerId), { grants: 1, xp: 1, cards: 0, avatars: 0 });

    // Replay is idempotent
    const replay = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/recognition/retract",
      headers,
      payload: { tenantId, learnerId: input.learnerId, completionIds: [input.completionId], incidentId: "inc-1", reason: "wrong_answer_key" },
    });
    assert.equal(replay.statusCode, 200);
    assert.deepEqual(replay.json(), { incidentId: "inc-1", retractedCount: 0, alreadyRetractedCount: 1 });

    // Next 1-star participation session sees 0 active prior stars (not 3 retracted stars), so 0 + 1 = 1 < 3 (explorer-hat not unlocked yet)
    const nextSessionId = randomUUID();
    const next = await deliver({
      ...input,
      sessionId: nextSessionId,
      completionId: deriveCompletionId(tenantId, input.learnerId, nextSessionId),
      masteryStatus: "practice-completed",
      evidenceOutcome: "participation_only",
      independentCorrect: 0,
      supportedSteps: 0,
    });
    assert.equal(next.status, 200);
    assert.equal(next.body.recognitionGrant.effortStars, 1);
    assert.deepEqual(next.body.recognitionGrant.avatarUnlockIds, []);
    assert.equal((await counts(input.learnerId)).avatars, 0);
  });
});
