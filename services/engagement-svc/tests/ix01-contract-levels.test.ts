/**
 * IX01 — contract pins for the engagement payloads the frontends' contract
 * stubs render (@aivo/ui-state-contracts payloads.ts), against the REAL
 * routes (harness follows bx04-review-fixes.test.ts):
 *
 *   - GET /api/engagement/learners/:learnerId/levels (BX04 item 3): the
 *     { learnerId, levels } envelope and the frozen seven-key row, derived
 *     from a learning-svc progress double answering the real
 *     progress-to-grade-level subject shape;
 *   - POST /api/engagement/internal/lesson-completed: the LessonRewards
 *     block a completion echo renders — the REAL computation, pinned key for
 *     key against FIXTURE_LESSON_COMPLETE_REWARDS (learning-svc's suite pins
 *     the verbatim pass-through separately);
 *   - POST /api/engagement/xp/award: a body naming xpAmount (or any client
 *     reward number) is still the typed 400 client_xp_not_allowed, and the
 *     exported route schema declares NO xpAmount property — the award is
 *     server-computed, never client-posted.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { FastifyInstance } from "fastify";
import {
  FIXTURE_ENGAGEMENT_LEVELS,
  FIXTURE_LESSON_COMPLETE_REWARDS,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let serviceHeaders: Record<string, string> = {};
let learningStub: Server | null = null;

const tenantId = randomUUID();
const ids = { learnerUser: "", learner: "", parent: "" };
const tokens: Record<string, string> = {};

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Exact key-set match; primitive shapes agree wherever neither side is null. */
function assertSameShape(actual: Record<string, unknown>, fixture: Record<string, unknown>, label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(fixture).sort(), `${label}: key set`);
  for (const key of Object.keys(fixture)) {
    const a = shapeOf(actual[key]);
    const f = shapeOf(fixture[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

before(async () => {
  if (SKIP) return;

  // The levels route reads LEARNING_SVC_URL at module load — bind the double
  // (answering the REAL progress-to-grade-level subject shape) before
  // src/index.js is imported.
  learningStub = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        subjects: {
          math: { subjectKey: "math", gradeBand: "4", deliveryLevel: "3", caughtUp: false, skillsToGrade: 7, counts: { masteredIndependent: 5 } },
          reading: { subjectKey: "reading", gradeBand: "4", deliveryLevel: "4", caughtUp: true, skillsToGrade: 0, counts: { masteredIndependent: 11 } },
          // No deliveryLevel/skillsToGrade yet: the nullable row fields.
          science: { subjectKey: "science", gradeBand: "4", deliveryLevel: null, caughtUp: false, skillsToGrade: null, counts: {} },
        },
      }),
    );
  });
  await new Promise<void>((resolve) => learningStub!.listen(0, "127.0.0.1", resolve));
  const stubPort = (learningStub.address() as { port: number }).port;
  process.env.LEARNING_SVC_URL = `http://127.0.0.1:${stubPort}`;

  const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
  const { signJWT, internalServiceHeaders } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values({ id: tenantId, name: "IX01 Levels Tenant", type: "B2C_FAMILY" } as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "IX01 Parent", role: "PARENT", email: `ix01-p-${randomUUID()}@test.local` } as any)
    .returning();
  ids.parent = parent.id;
  const [user] = await db
    .insert(users)
    .values({ tenantId, name: "IX01 Kid", role: "LEARNER", email: `ix01-l-${randomUUID()}@test.local` } as any)
    .returning();
  ids.learnerUser = user.id;
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: user.id, parentId: ids.parent, name: "IX01 Kid", gradeLevel: "4" } as any)
    .returning();
  ids.learner = learner.id;

  tokens.learner = await signJWT({ sub: ids.learnerUser, role: "LEARNER", tenantId } as any);
  serviceHeaders = internalServiceHeaders({ serviceName: "learning-svc", audience: "engagement-svc" });
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (teardown) await teardown();
  if (learningStub) await new Promise<void>((resolve) => learningStub!.close(() => resolve()));
});

test("levels route answers the frozen { learnerId, levels } envelope and seven-key row (IX01 ↔ BX04)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/engagement/learners/${ids.learner}/levels`,
    headers: { authorization: `Bearer ${tokens.learner}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as typeof FIXTURE_ENGAGEMENT_LEVELS;

  assertSameShape(body as never, FIXTURE_ENGAGEMENT_LEVELS as never, "envelope");
  assert.equal(body.learnerId, ids.learner, "the requested learner id is echoed");
  assert.equal(body.levels.length, 3, "one row per tutor-mapped subject the progress read carried");

  const fixtureRow = FIXTURE_ENGAGEMENT_LEVELS.levels[0]!;
  for (const row of body.levels) {
    assertSameShape(row as never, fixtureRow as never, `row ${row.tutorSlug}`);
    assert.equal(typeof row.caughtUp, "boolean", row.tutorSlug);
    assert.equal(typeof row.skillsMastered, "number", row.tutorSlug);
  }
  // Rows sort by tutorSlug (the route sorts before answering).
  const slugs = body.levels.map((l) => l.tutorSlug);
  assert.deepEqual(slugs, [...slugs].sort());

  // The mapping itself: subject → tutor, deliveryLevel → deliveryBand,
  // counts.masteredIndependent → skillsMastered, absent counts → 0.
  const by = Object.fromEntries(body.levels.map((l) => [l.tutorSlug, l]));
  assert.equal(by.nova!.subjectKey, "math");
  assert.equal(by.nova!.deliveryBand, "3");
  assert.equal(by.nova!.skillsMastered, 5);
  assert.equal(by.sage!.caughtUp, true);
  assert.equal(by.sage!.skillsToGrade, 0);
  assert.equal(by.spark!.deliveryBand, null);
  assert.equal(by.spark!.skillsToGrade, null);
  assert.equal(by.spark!.skillsMastered, 0);
});

test("internal lesson-completed computes the frozen LessonRewards key set (IX01 ↔ BX04)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/engagement/internal/lesson-completed",
    headers: serviceHeaders,
    payload: {
      sessionId: randomUUID(),
      tenantId,
      learnerId: ids.learner,
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson",
      independentCorrect: 4,
      supportedSteps: 1,
      graphSkillIds: ["ccss-math.4.NBT.B.4"],
      firstTimeSkill: true,
      deliveryBand: "4",
      gradeBand: "4",
      stars: 3,
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as { alreadyAwarded: boolean; rewards: typeof FIXTURE_LESSON_COMPLETE_REWARDS; recognitionGrant: null };
  // alreadyAwarded stays on THIS internal envelope; learning-svc echoes only
  // `rewards` to the learner (pinned in its own ix01 suite).
  assert.deepEqual(Object.keys(body).sort(), ["alreadyAwarded", "recognitionGrant", "rewards"]);
  assert.equal(body.alreadyAwarded, false);
  assert.equal(body.recognitionGrant, null);

  assertSameShape(body.rewards as never, FIXTURE_LESSON_COMPLETE_REWARDS as never, "rewards");
  assertSameShape(body.rewards.streak as never, FIXTURE_LESSON_COMPLETE_REWARDS.streak as never, "rewards.streak");
  const up = body.rewards.levelUp;
  assert.ok(up === null || (typeof up.from === "number" && typeof up.to === "number"), "levelUp is null or {from,to}");
  assert.ok(Array.isArray(body.rewards.questsAdvanced));
  assert.ok(body.rewards.xpAwarded > 0, "a real award, never 0 on first consumption");
});

test("xp/award refuses a client-posted xpAmount (400 client_xp_not_allowed); the public schema carries none (IX01 ↔ BX04)", { skip: SKIP }, async () => {
  for (const forged of [{ xpAmount: 999 }, { coinReward: 50 }, { gemReward: 5 }]) {
    const res = await app.inject({
      method: "POST",
      url: "/api/engagement/xp/award",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { learnerId: ids.learner, eventType: "sel_checkin", evidenceRef: `ix01-${Object.keys(forged)[0]}`, ...forged },
    });
    assert.equal(res.statusCode, 400, `${JSON.stringify(forged)}: ${res.body}`);
    assert.equal(res.json().error, "client_xp_not_allowed", JSON.stringify(forged));
  }

  // The exported route schema is the public wire contract: its body declares
  // NO xpAmount/coinReward/gemReward property — what happened (eventType +
  // evidenceRef) crosses the wire, never what it is worth.
  const { xpAwardSchema } = await import("../src/routes/schemas.js");
  const bodySchema = xpAwardSchema.body as { type: string; properties?: Record<string, unknown> };
  assert.equal(bodySchema.type, "object");
  for (const reward of ["xpAmount", "coinReward", "gemReward"]) {
    assert.equal(bodySchema.properties?.[reward], undefined, `schema must not declare ${reward}`);
  }
});
