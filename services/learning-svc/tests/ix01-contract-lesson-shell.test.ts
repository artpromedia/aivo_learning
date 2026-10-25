/**
 * IX01 — contract pins for the lesson-shell wire payloads the frontends'
 * contract stubs render (@aivo/ui-state-contracts payloads.ts), against the
 * REAL routes:
 *
 *   - GET  /api/learning/lesson-shell/tutors            — base envelope, and
 *     with ?learnerId= the readiness map (BX03/BX05, IX01 item 5);
 *   - POST /api/learning/lesson-shell/intake            — resolved /
 *     unresolved / open_topic states (BX03 items 3 + 7);
 *   - POST /api/learning/lesson-shell/prepare           — the ready
 *     response's lessonGoal with its CLOSED kind/role enums (BX02/BX03);
 *   - POST /api/learning/lesson-shell/:id/complete      — the rewards block
 *     is echoed VERBATIM from engagement-svc's internal lesson-completed
 *     reply (BX04): this suite pins the pass-through against the fixture;
 *     the fixture ↔ real engagement COMPUTATION pin lives in
 *     engagement-svc/tests/ix01-contract-levels.test.ts.
 *
 * DB-backed; boot + seedLearner follow bx03-intake-open-topic.integration.
 * A local HTTP double stands in for engagement-svc (the route reads
 * ENGAGEMENT_SVC_URL at module load, so the double binds before boot).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  FIXTURE_INTAKE_OPEN_TOPIC,
  FIXTURE_INTAKE_RESOLVED,
  FIXTURE_INTAKE_UNRESOLVED,
  FIXTURE_LESSON_COMPLETE_REWARDS,
  FIXTURE_LESSON_SHELL_TUTORS,
  FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER,
  FIXTURE_PREPARE_LESSON_GOAL,
  LESSON_GOAL_KINDS,
  SERVED_ROLES,
  TUTOR_READINESS_STATES,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
let engagementStub: Server | null = null;
let engagementCalls = 0;
const ENV_KEYS = ["AIVO_OPEN_TOPIC_LESSONS", "ENGAGEMENT_SVC_URL"] as const;
const envWas: Record<string, string | undefined> = {};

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

/** Engagement double: the SAME wire reply internal-engagement.ts sends, with
 * the frozen fixture as the rewards block — so the pass-through assertion
 * below can only pass when the route echoes `rewards` verbatim. */
function startEngagementStub(): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      engagementCalls++;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ alreadyAwarded: false, rewards: FIXTURE_LESSON_COMPLETE_REWARDS }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

before(async () => {
  if (SKIP) return;
  for (const k of ENV_KEYS) envWas[k] = process.env[k];
  // mastery-signal-emitter.ts reads ENGAGEMENT_SVC_URL at module load — the
  // double must exist (and the env point at it) BEFORE the app boots.
  const stub = await startEngagementStub();
  engagementStub = stub.server;
  process.env.ENGAGEMENT_SVC_URL = stub.url;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  if (SKIP) return;
  for (const k of ENV_KEYS) {
    if (envWas[k] === undefined) delete process.env[k];
    else process.env[k] = envWas[k];
  }
  engagementStub?.close();
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(grade = "3") {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = {
    grade_band: grade,
    delivery_level: grade,
    delivery_levels: { math: grade },
    delivery_levels_status: { math: "placed" },
  };
  const [t] = await db.insert(tenants).values({ name: `ix01-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "IX01 Parent", email: `ix01-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "IX01 Learner", email: `ix01-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "IX01 Learner", gradeLevel: grade, curriculumAlignment: alignment } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learner, token };
}

test("tutors: base envelope, and ?learnerId= adds the frozen readiness map (IX01 item 5)", { skip: SKIP }, async () => {
  const { learner, token } = await seedLearner("3");

  // The service authenticates every request; without ?learnerId= the reply
  // still carries only the base envelope.
  const base = await app.inject({
    method: "GET",
    url: "/api/learning/lesson-shell/tutors",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(base.statusCode, 200, base.body);
  const b = base.json();
  assert.deepEqual(Object.keys(b).sort(), Object.keys(FIXTURE_LESSON_SHELL_TUTORS).sort(), "base envelope");
  assert.equal(b.tutors.length, 14, "the 14-tutor catalog");
  // The registry owns the full card; IX01 freezes these identity keys.
  for (const card of [...b.tutors, b.homework]) {
    for (const key of ["slug", "name", "emoji", "subject"]) {
      assert.equal(typeof card[key], "string", `tutor card ${card.slug ?? "?"}.${key}`);
    }
  }

  const withLearner = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/tutors?learnerId=${learner.id}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(withLearner.statusCode, 200, withLearner.body);
  const w = withLearner.json();
  assert.deepEqual(
    Object.keys(w).sort(),
    Object.keys(FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER).sort(),
    "learner envelope adds exactly learnerId + readiness",
  );
  assert.equal(w.learnerId, learner.id);
  const slugs = Object.keys(w.readiness);
  assert.equal(slugs.length, 14, "one readiness entry per catalog tutor");
  const fixtureEntry = FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER.readiness.nova!;
  for (const slug of slugs) {
    assertSameShape(w.readiness[slug], fixtureEntry as never, `readiness.${slug}`);
    assert.ok(
      (TUTOR_READINESS_STATES as readonly string[]).includes(w.readiness[slug].readiness),
      `readiness.${slug}: "${w.readiness[slug].readiness}" outside the closed set`,
    );
  }
});

test("intake: resolved / unresolved / open_topic answer the frozen state shapes (BX03)", { skip: SKIP }, async () => {
  delete process.env.AIVO_OPEN_TOPIC_LESSONS;
  const { learner, token } = await seedLearner("3");

  const resolved = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/intake",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, text: "fractions on a number line" },
  });
  assert.equal(resolved.statusCode, 200, resolved.body);
  const r = resolved.json();
  assert.equal(r.state, "resolved");
  assertSameShape(r, FIXTURE_INTAKE_RESOLVED as never, "resolved");
  assert.ok(["high", "medium"].includes(r.confidence), `confidence "${r.confidence}" outside the closed set`);

  const unresolved = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/intake",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, text: "my cat" },
  });
  assert.equal(unresolved.statusCode, 200, unresolved.body);
  const u = unresolved.json();
  assert.equal(u.state, "unresolved");
  // The no-graph-match reply carries the detected tutor (the fixture's shape);
  // the empty-text/photo replies drop tutorSlug — that optionality is typed.
  assertSameShape(u, FIXTURE_INTAKE_UNRESOLVED as never, "unresolved");
  assert.equal(typeof u.openTopicAvailable, "boolean");

  // Kill switch on: the same unresolved text routes to the open_topic state.
  process.env.AIVO_OPEN_TOPIC_LESSONS = "true";
  try {
    const open = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/intake",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: learner.id, text: "my cat" },
    });
    assert.equal(open.statusCode, 200, open.body);
    const o = open.json();
    assert.equal(o.state, "open_topic");
    assertSameShape(o, FIXTURE_INTAKE_OPEN_TOPIC as never, "open_topic");
    assertSameShape(o.openTopic, FIXTURE_INTAKE_OPEN_TOPIC.openTopic as never, "open_topic.openTopic");
  } finally {
    delete process.env.AIVO_OPEN_TOPIC_LESSONS;
  }
});

test("prepare ready carries the frozen lessonGoal; complete echoes the rewards block verbatim (BX02/BX03/BX04)", { skip: SKIP }, async () => {
  const { learner, token } = await seedLearner("3");

  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      learnerId: learner.id,
      tutorSlug: "nova",
      mode: "lesson",
      startFresh: true,
      objectiveGraphSkillId: "ccss-math.3.NF.A.1",
    },
  });
  assert.equal(prep.statusCode, 200, prep.body);
  const body = prep.json();
  assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 300));

  // lessonGoal: all seven frozen keys, closed kind/role enums.
  assert.ok(body.lessonGoal, "a ready serve with a plan carries lessonGoal");
  assertSameShape(body.lessonGoal, FIXTURE_PREPARE_LESSON_GOAL as never, "lessonGoal");
  assert.ok(
    (LESSON_GOAL_KINDS as readonly string[]).includes(body.lessonGoal.kind),
    `lessonGoal.kind "${body.lessonGoal.kind}" outside the closed set`,
  );
  assert.ok(
    body.lessonGoal.role === null || (SERVED_ROLES as readonly string[]).includes(body.lessonGoal.role),
    `lessonGoal.role "${body.lessonGoal.role}" outside the closed set`,
  );
  for (const support of body.lessonGoal.supports) {
    assert.ok(["read_aloud", "visuals", "small_steps"].includes(support), `support "${support}"`);
  }

  // Complete the lesson end-to-end (bx03 answer loop: server truth from the
  // session row, because the client projection carries no answer keys).
  const sessionId = body.sessionId as string;
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  const lesson = (row.sessionData as any).lessonShell.lesson;
  for (const step of lesson.steps) {
    const r = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/answer`,
      headers: { authorization: `Bearer ${token}` },
      payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `ix01-${sessionId}-${step.id}` },
    });
    assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
  }

  const callsBefore = engagementCalls;
  const done = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });
  assert.equal(done.statusCode, 200, done.body);
  const completed = done.json();
  assert.equal(completed.status, "COMPLETED");
  assert.ok(engagementCalls > callsBefore, "the synchronous award echo reached engagement-svc");

  // BX04: `rewards` is the engagement reply's rewards block, VERBATIM — the
  // double answered the frozen fixture, so any reshaping (dropped key, added
  // key, alreadyAwarded leaking in) fails this exact-key comparison.
  assert.ok(completed.rewards, "rewards present when the synchronous echo succeeded");
  assertSameShape(completed.rewards, FIXTURE_LESSON_COMPLETE_REWARDS as never, "rewards");
  assertSameShape(completed.rewards.streak, FIXTURE_LESSON_COMPLETE_REWARDS.streak as never, "rewards.streak");
  assert.deepEqual(completed.rewards, FIXTURE_LESSON_COMPLETE_REWARDS, "echoed verbatim, value for value");
});
