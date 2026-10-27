/**
 * BX04 — server-authoritative gamification:
 *   - a client body carrying xpAmount is refused (400), never honoured;
 *   - lesson/homework completions are server-awarded only (the public route
 *     refuses them; the internal lesson-completed intake is the one source);
 *   - a replayed lesson.completed lands ONE award (idempotent per session);
 *   - a supported-only session earns participation XP, zero mastery XP;
 *   - learner.level_up awards a badge once (idempotent by badge identity);
 *   - a graph-bound quest chapter advances only on matching lesson evidence,
 *     and never from the client's quest-complete POST.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let serviceHeaders: Record<string, string> = {};

const tenantId = randomUUID();
const ids = { learnerUser: "", learner: "", parent: "" };
const tokens: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
  const { signJWT, internalServiceHeaders } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values({ id: tenantId, name: "BX04 Tenant", type: "B2C_FAMILY" } as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "BX04 Parent", role: "PARENT", email: `bx04-p-${randomUUID()}@test.local` } as any)
    .returning();
  ids.parent = parent.id;
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId, name: "BX04 Kid", role: "LEARNER", email: `bx04-l-${randomUUID()}@test.local` } as any)
    .returning();
  ids.learnerUser = learnerUser.id;
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: ids.learnerUser, parentId: ids.parent, name: "BX04 Kid", gradeLevel: "3" } as any)
    .returning();
  ids.learner = learner.id;

  tokens.learner = await signJWT({ sub: ids.learnerUser, role: "LEARNER", tenantId } as any);
  serviceHeaders = internalServiceHeaders({ serviceName: "learning-svc", audience: "engagement-svc" });
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (teardown) await teardown();
});

async function awardAsLearner(payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/engagement/xp/award",
    headers: { authorization: `Bearer ${tokens.learner}` },
    payload: { learnerId: ids.learner, ...payload },
  });
  return { status: res.statusCode, body: res.json() };
}

async function lessonCompleted(payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/engagement/internal/lesson-completed",
    headers: serviceHeaders,
    payload: { tenantId, learnerId: ids.learner, ...payload },
  });
  return { status: res.statusCode, body: res.json() };
}

describe("BX04 server-authoritative XP", () => {
  it("refuses a client body carrying xpAmount with 400", { skip: SKIP }, async () => {
    const r = await awardAsLearner({ eventType: "sel_checkin", xpAmount: 1000 });
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.error, "client_xp_not_allowed");
  });

  it("refuses client-posted lesson_completed (server-awarded only)", { skip: SKIP }, async () => {
    const r = await awardAsLearner({ eventType: "lesson_completed" });
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.error, "server_awarded_event");
  });

  it("computes client-postable awards from the server policy", { skip: SKIP }, async () => {
    const r = await awardAsLearner({ eventType: "sel_checkin", evidenceRef: "checkin-1" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.xpAwarded, 5, "sel_checkin base XP from the default policy");
  });

  it("awards a supported-only session participation XP and zero mastery XP", { skip: SKIP }, async () => {
    const sessionId = randomUUID();
    const r = await lessonCompleted({
      sessionId,
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson",
      independentCorrect: 0,
      supportedSteps: 3,
      graphSkillIds: ["ccss-math.3.NF.A.1"],
      firstTimeSkill: false,
      deliveryBand: "2",
      gradeBand: "3",
      stars: 1,
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.alreadyAwarded, false);
    // base 10 + 0×3 (no independent mastery) + 3×1 (supported participation)
    assert.equal(r.body.rewards.xpAwarded, 13, JSON.stringify(r.body.rewards));
  });

  it("lands exactly one award per session however often the event is delivered", { skip: SKIP }, async () => {
    const sessionId = randomUUID();
    const payload = {
      sessionId,
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson" as const,
      independentCorrect: 4,
      supportedSteps: 1,
      graphSkillIds: ["ccss-math.3.NF.A.1"],
      firstTimeSkill: true,
      deliveryBand: "3",
      gradeBand: "3",
      stars: 3,
    };
    const first = await lessonCompleted(payload);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.alreadyAwarded, false);
    // base 10 + 4×3 + 1×1 + first-skill 10 + on-grade 5 = 38
    assert.equal(first.body.rewards.xpAwarded, 38, JSON.stringify(first.body.rewards));
    const replay = await lessonCompleted(payload);
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.alreadyAwarded, true);
    // The replay answers with the ORIGINALLY recorded award: in the
    // drain-first race, this response is what the completion screen renders.
    assert.equal(replay.body.rewards.xpAwarded, 38, "replay echoes the recorded award");
    assert.equal(replay.body.rewards.totalXp, first.body.rewards.totalXp, "replay moved the total");
  });

  it("level_up awards one badge, idempotently", { skip: SKIP }, async () => {
    const payload = {
      kind: "level_up",
      tenantId,
      learnerId: ids.learner,
      subjectKey: "math",
      tutorSlug: "nova",
      from: "2",
      to: "3",
    };
    const first = await app.inject({ method: "POST", url: "/api/engagement/internal/level-event", headers: serviceHeaders, payload });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().alreadyAwarded, false);
    assert.equal(first.json().badge.badgeType, "level_up:math:3");
    const replay = await app.inject({ method: "POST", url: "/api/engagement/internal/level-event", headers: serviceHeaders, payload });
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal(replay.json().alreadyAwarded, true);
  });

  it("advances a graph-bound quest only on matching lesson evidence, never from the client POST", { skip: SKIP }, async () => {
    const { quests, questProgress } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    // Random chapter number: the suite may rerun against a shared database,
    // and (world_key, chapter_number) is unique.
    const [quest] = await db
      .insert(quests)
      .values({
        worldKey: "nova_number_galaxy",
        chapterNumber: 100000 + Math.floor(Math.random() * 800000),
        title: "BX04 fractions chapter",
        subject: "Mathematics",
        tutorSlug: "nova",
        graphSkillIds: ["ccss-math.3.NF.A.1"],
        xpReward: 50,
      } as any)
      .returning();
    await db.insert(questProgress).values({ learnerId: ids.learner, questId: quest.id, status: "IN_PROGRESS", score: 0 } as any);

    // The client cannot complete a graph-bound chapter.
    const clientComplete = await app.inject({
      method: "POST",
      url: "/api/engagement/quests/complete",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { learnerId: ids.learner, questId: quest.id, score: 100 },
    });
    assert.equal(clientComplete.statusCode, 409, clientComplete.body);
    assert.equal(clientComplete.json().error, "evidence_required");

    // Evidence on an UNRELATED skill advances nothing.
    const miss = await lessonCompleted({
      sessionId: randomUUID(),
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson",
      independentCorrect: 3,
      supportedSteps: 0,
      graphSkillIds: ["ngss.3-LS1-1"],
      deliveryBand: "3",
      gradeBand: "3",
      stars: 3,
    });
    assert.equal(miss.status, 200);
    assert.equal(miss.body.rewards.questsAdvanced.length, 0, JSON.stringify(miss.body.rewards));

    // Matching evidence advances the chapter.
    const hit = await lessonCompleted({
      sessionId: randomUUID(),
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson",
      independentCorrect: 3,
      supportedSteps: 0,
      graphSkillIds: ["ccss-math.3.NF.A.1"],
      deliveryBand: "3",
      gradeBand: "3",
      stars: 3,
    });
    assert.equal(hit.status, 200);
    assert.equal(hit.body.rewards.questsAdvanced.length, 1, JSON.stringify(hit.body.rewards));
    assert.equal(hit.body.rewards.questsAdvanced[0].score, 25);
    const [progressNow] = await db.select().from(questProgress).where(eq(questProgress.questId, quest.id));
    assert.equal(progressNow.score, 25);
    assert.equal(progressNow.status, "IN_PROGRESS");
  });

  it("rejects internal intake without a verified service identity", { skip: SKIP }, async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/lesson-completed",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { sessionId: randomUUID(), tenantId, learnerId: ids.learner },
    });
    assert.equal(res.statusCode, 401, res.body);
  });
});
