/**
 * K4 — Kindergarten progress projection (contracts-k1-k6.md § K4): the route
 * on real Postgres with a FAKE tutor-svc feed (ok and unavailable), the
 * authorization edge, `teacherChecked` from confirmed K3 reviews, and the
 * status rule at every boundary.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const SERVICE_TOKEN = "k4-test-internal-token";
let db: any, closeDb: any, app: any;

/** The fake tutor-svc: what it answers next, and what it saw. */
const tutor: { mode: "ok" | "down" | "http500" | "malformed"; skills: unknown[]; seen: Array<{ url: string; headers: Record<string, string> }> } = { mode: "ok", skills: [], seen: [] };
const fakeFetch: typeof fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : (input as Request).url;
  tutor.seen.push({ url, headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)) });
  if (tutor.mode === "down") throw new Error("ECONNREFUSED");
  if (tutor.mode === "http500") return new Response("boom", { status: 500 });
  if (tutor.mode === "malformed") return new Response(JSON.stringify({ nope: true }), { status: 200, headers: { "content-type": "application/json" } });
  const learnerId = new URL(url).searchParams.get("learnerId");
  return new Response(JSON.stringify({ learnerId, skills: tutor.skills }), { status: 200, headers: { "content-type": "application/json" } });
};

before(async () => {
  if (SKIP) return;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  const { registerKProgressRoutes } = await import("../src/routes/k-progress.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerDomainItemRoutes(app, db);
  registerKProgressRoutes(app, db, { fetchImpl: fakeFetch, tutorBaseUrl: () => "http://tutor.test", timeoutMs: 500 });
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (db && closeDb) await closeDb(db);
});

const COUNT = "ccss-math.K.CC.A.1";
const COUNT_ON = "ccss-math.K.CC.A.2";

async function seedWorld() {
  const { tenants, users, learners, learnerTeachers } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  const stamp = tenantId.slice(0, 8);
  await db.insert(tenants).values({ id: tenantId, name: `k4-${stamp}`, slug: `k4-${stamp}` });
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Pat", role: "PARENT", email: `p-${stamp}@t.test` }).returning({ id: users.id });
  const [other] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Other", role: "PARENT", email: `o-${stamp}@t.test` }).returning({ id: users.id });
  const [learner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Maya", dateOfBirth: "2021-01-01" }).returning({ id: learners.id });
  const [teacher] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Ms. Lee", role: "TEACHER", email: `t-${stamp}@t.test` }).returning({ id: users.id });
  await db.insert(learnerTeachers).values({ learnerId: learner.id, teacherUserId: teacher.id, teacherEmail: `t-${stamp}@t.test`, invitedBy: parent.id, tenantId, status: "ACCEPTED" });
  return {
    tenantId,
    learnerId: learner.id,
    parentJwt: await signJWT({ sub: parent.id, tenantId, role: "PARENT" } as never),
    otherJwt: await signJWT({ sub: other.id, tenantId, role: "PARENT" } as never),
    learnerJwt: await signJWT({ sub: learner.id, tenantId, role: "LEARNER", learnerId: learner.id } as never),
    teacherJwt: await signJWT({ sub: teacher.id, tenantId, role: "TEACHER" } as never),
  };
}

const feedSkill = (skillId: string, over: Record<string, unknown> = {}) => ({
  skillId, subject: "math", tutorKey: "nova", independentCount: 0, supportedCount: 0, attempts: 0, sessions: 0, lastAnsweredAt: null, transferServed: false, ...over,
});
const progress = (learnerId: string, jwt: string, qs = "") =>
  app.inject({ method: "GET", url: `/api/learning/learners/${learnerId}/k-progress${qs}`, headers: { authorization: `Bearer ${jwt}` } });

async function confirmKSummative(w: { tenantId: string; learnerId: string; teacherJwt: string }, skillId: string) {
  const sessionId = randomUUID();
  const stepId = `seg:${skillId}-summative`;
  const intake = await app.inject({
    method: "POST", url: "/api/learning/internal/k-summative-reviews", headers: { "x-service-token": SERVICE_TOKEN },
    payload: {
      tenantId: w.tenantId, learnerId: w.learnerId, sessionId, stepId, taskId: `${skillId}-summative`, taskVersion: 1,
      contentPackId: "math-k-lessons-fall-2026", contentPackVersion: "1.0.0", skillId, subject: "math", title: "Show me", prompt: "Count.",
      response: { choiceId: "c1", choiceLabel: "5" }, serverVerdict: "correct",
      rubric: { version: `math-k-lessons-fall-2026@1.0.0:${skillId}-summative`, criteria: [
        { id: "accuracy", description: "", levels: [{ score: 0, label: "", descriptor: "" }, { score: 2, label: "", descriptor: "" }] },
        { id: "independence", description: "", levels: [{ score: 0, label: "", descriptor: "" }, { score: 2, label: "", descriptor: "" }] },
      ] },
      answeredAt: new Date().toISOString(), idempotencyKey: `k-summative:${sessionId}:${stepId}:1`,
    },
  });
  assert.equal(intake.statusCode, 200, intake.body);
  const decided = await app.inject({
    method: "POST", url: `/api/learning/domain-reviews/${intake.json().responseId}/decide`, headers: { authorization: `Bearer ${w.teacherJwt}` },
    payload: { decision: "confirm", criteria: [{ id: "accuracy", score: 2 }, { id: "independence", score: 2 }] },
  });
  assert.equal(decided.statusCode, 200, decided.body);
}

test("k-progress: the parent reads the projection; counts come from the tutor feed, titles from the graph, teacherChecked from confirmed K reviews", { skip: SKIP }, async () => {
  const w = await seedWorld();
  tutor.mode = "ok";
  tutor.seen = [];
  tutor.skills = [
    feedSkill(COUNT, { independentCount: 3, supportedCount: 1, attempts: 5, sessions: 2 }),
    feedSkill(COUNT_ON, { independentCount: 3, supportedCount: 0, attempts: 3, sessions: 2 }),
    feedSkill("k-test.unknown.skill", { subject: "reading", independentCount: 0, supportedCount: 2, attempts: 2, sessions: 1 }),
  ];
  await confirmKSummative(w, COUNT);

  const res = await progress(w.learnerId, w.parentJwt);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.contract, "k-progress/1");
  assert.equal(body.learnerId, w.learnerId);
  assert.ok(!Number.isNaN(Date.parse(body.measuredAt)));
  assert.deepEqual(body.source, { tutorEvidence: "ok", reviews: "ok" });
  assert.deepEqual(body.subjects.map((s: any) => [s.subject, s.title]), [["math", "Math"], ["reading", "Reading"]]);
  const math = body.subjects[0];
  const count = math.skills.find((s: any) => s.skillId === COUNT);
  const countOn = math.skills.find((s: any) => s.skillId === COUNT_ON);
  assert.equal(count.title, "Count to 100 by ones and tens");
  assert.equal(count.status, "secure", "≥3 independent across ≥2 sessions AND teacher-checked");
  assert.equal(count.teacherChecked, true);
  assert.equal(count.independentCount, 3);
  assert.equal(count.supportedCount, 1);
  assert.equal(countOn.status, "developing", "the same counts without the teacher's check never read as secure");
  assert.equal(countOn.teacherChecked, false);
  const reading = body.subjects[1].skills[0];
  assert.equal(reading.status, "emerging");
  assert.equal(reading.title, "k-test.unknown.skill", "an unknown skill keeps its id as the title (never invented)");
  // Never a θ / percentile / grade equivalent anywhere in the body.
  assert.doesNotMatch(JSON.stringify(body), /theta|percentile|gradeEquivalent|mastery/i);

  // The internal feed was called with the service identity and the learner's tenant.
  const call = tutor.seen.at(-1)!;
  assert.equal(call.url, `http://tutor.test/api/tutor/internal/k-lessons/progress?tenantId=${w.tenantId}&learnerId=${w.learnerId}`);
  assert.equal(call.headers["x-service-token"], SERVICE_TOKEN);
  assert.equal(call.headers["x-internal-service"] ?? call.headers["x-service-name"], "learning-svc");

  // ?subject= narrows; the learner themself and the linked teacher may read; a stranger gets the shared 404.
  const onlyReading = await progress(w.learnerId, w.parentJwt, "?subject=reading");
  assert.deepEqual(onlyReading.json().subjects.map((s: any) => s.subject), ["reading"]);
  assert.equal((await progress(w.learnerId, w.learnerJwt)).statusCode, 200);
  assert.equal((await progress(w.learnerId, w.teacherJwt)).statusCode, 200);
  assert.equal((await progress(w.learnerId, w.otherJwt)).statusCode, 404);
  assert.equal((await app.inject({ method: "GET", url: `/api/learning/learners/${w.learnerId}/k-progress` })).statusCode, 401);
});

test("k-progress: tutor-svc unreachable, erroring or off-contract → 200 with tutorEvidence unavailable and no subjects", { skip: SKIP }, async () => {
  const w = await seedWorld();
  await confirmKSummative(w, COUNT);
  for (const mode of ["down", "http500", "malformed"] as const) {
    tutor.mode = mode;
    const res = await progress(w.learnerId, w.parentJwt);
    assert.equal(res.statusCode, 200, `${mode}: ${res.body}`);
    const body = res.json();
    assert.deepEqual(body.source, { tutorEvidence: "unavailable", reviews: "ok" }, mode);
    assert.deepEqual(body.subjects, [], `${mode}: nothing is invented from the reviews alone`);
    assert.equal(body.contract, "k-progress/1");
  }
  tutor.mode = "ok";
});

test("status rule at every boundary (pure)", async () => {
  const { kSkillStatus, projectKProgress, tutorSvcBaseUrl } = await import("../src/services/k-progress.js");
  const at = (attempts: number, independentCount: number, sessions: number, teacherChecked: boolean) => kSkillStatus({ attempts, independentCount, sessions, teacherChecked });
  assert.equal(at(0, 0, 0, false), "not_started");
  assert.equal(at(0, 0, 0, true), "not_started", "a teacher check without any attempt is still not started");
  assert.equal(at(1, 0, 1, false), "emerging");
  assert.equal(at(4, 0, 3, true), "emerging", "attempts but no independent correct answer");
  assert.equal(at(1, 1, 1, false), "developing");
  assert.equal(at(3, 2, 2, true), "developing", "2 independent is not secure");
  assert.equal(at(3, 3, 1, true), "developing", "3 independent in ONE session is not secure");
  assert.equal(at(3, 3, 2, false), "developing", "3 independent across 2 sessions without the teacher's check is not secure");
  assert.equal(at(3, 3, 2, true), "secure");
  assert.equal(at(9, 7, 5, true), "secure");

  const checked = new Set([COUNT]);
  const unavailable = projectKProgress({ learnerId: "l", skills: null, teacherChecked: checked });
  assert.deepEqual(unavailable.subjects, []);
  assert.equal(unavailable.source.tutorEvidence, "unavailable");
  const projected = projectKProgress({ learnerId: "l", skills: [feedSkill(COUNT, { attempts: 3, independentCount: 3, sessions: 2 }) as never], teacherChecked: checked });
  assert.equal(projected.subjects[0].skills[0].status, "secure");
  assert.equal(projected.subjects[0].title, "Math");

  assert.equal(tutorSvcBaseUrl({ TUTOR_SVC_URL: "http://tutor:3006/" }), "http://tutor:3006");
  assert.equal(tutorSvcBaseUrl({ NODE_ENV: "production" }), null, "production fails closed without TUTOR_SVC_URL");
  assert.equal(tutorSvcBaseUrl({ NODE_ENV: "development" }), "http://localhost:3006");
});
