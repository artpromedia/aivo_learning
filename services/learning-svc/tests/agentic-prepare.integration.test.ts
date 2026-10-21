/**
 * The primary prepare path advertises the tutor-svc agent session (it used
 * to be reachable only through the web-local mirror), against real Postgres
 * and a stand-in tutor-svc availability endpoint. Synthetic learners.
 *
 *   - tutor-svc says yes → a ready (and a resumed) lesson carries
 *     `agentic: { available: true, sessionRoute }`, probed with the
 *     learning-svc service identity;
 *   - tutor-svc withholds → the honest reason, the lesson still serves;
 *   - tutor-svc not configured → `available: false`, the lesson still serves;
 *   - the plan row learning-svc persists for the run names its target in
 *     the shared skill-graph vocabulary — the objective tutor-svc binds the
 *     agent plan to (services/tutor-svc/src/lib/lesson-run-objective.ts).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
let tutorSvc: Server;
let answer: { status: number; body: Record<string, unknown> } = { status: 200, body: {} };
const probes: Array<{ url: string; service: string | undefined }> = [];

async function boot() {
  tutorSvc = createServer((req, res) => {
    probes.push({ url: String(req.url), service: req.headers["x-internal-service"] as string | undefined });
    res.writeHead(answer.status, { "content-type": "application/json" });
    res.end(JSON.stringify(answer.body));
  });
  await new Promise<void>((r) => tutorSvc.listen(0, "127.0.0.1", r));
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seed() {
  const { tenants, users, learners, subscriptions, brainStates, learnerProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ag-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `ag-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `ag-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "4" } as any).returning();
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: "4" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  return { learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function prepare(fam: { learnerId: string; token: string }, extra: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "spark", ...extra },
  });
  return res.json() as Record<string, any>;
}

before(async () => { if (SKIP) return; await boot(); });
after(async () => {
  if (SKIP) return;
  delete process.env.TUTOR_SVC_URL;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
  await new Promise<void>((r) => tutorSvc.close(() => r()));
});

test("tutor-svc says yes → ready and resumed lessons advertise the agent session", { skip: SKIP }, async () => {
  process.env.TUTOR_SVC_URL = `http://127.0.0.1:${(tutorSvc.address() as { port: number }).port}`;
  answer = { status: 200, body: { available: true, sessionRoute: "/api/tutor/agent/session", profileVersion: "spark-agent@1" } };
  const fam = await seed();
  const first = await prepare(fam, { startFresh: true });
  assert.equal(first.status, "ready", JSON.stringify(first).slice(0, 300));
  assert.deepEqual(first.agentic, { available: true, sessionRoute: "/api/tutor/agent/session", profileVersion: "spark-agent@1" });
  assert.ok(probes.some((p) => p.url === "/api/tutor/agent/availability?tutorKey=spark" && p.service === "learning-svc"));

  const resumed = await prepare(fam, { resumeSessionId: first.sessionId });
  assert.equal(resumed.status, "ready");
  assert.equal(resumed.sessionId, first.sessionId);
  assert.equal(resumed.agentic?.available, true);

  // The objective tutor-svc binds the agent plan to is really written, in
  // the shared skill-graph vocabulary, for this lesson run.
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const [plan] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, first.sessionId));
  assert.ok(plan, "learning-svc persisted a plan row for the lesson run");
  const target =
    (plan.instructionContract as { skills?: { targetSkill?: { id?: string } | null } } | null)?.skills?.targetSkill?.id ??
    (plan.masteryEvidencePlan as Array<{ skillId?: string }>)[0]?.skillId;
  assert.ok(typeof target === "string" && target.length > 0, "the run names its target skill");
  const known = new Set(SEED_GRAPHS.flatMap((g) => g.skills.map((s) => s.id)));
  assert.ok(known.has(target!), `${target} is a skill-graph id tutor-svc can plan against`);
});

test("tutor-svc withholds → the honest reason; the deterministic lesson still serves", { skip: SKIP }, async () => {
  process.env.TUTOR_SVC_URL = `http://127.0.0.1:${(tutorSvc.address() as { port: number }).port}`;
  answer = { status: 200, body: { available: false, reason: "agentic rollout flag is off" } };
  const r = await prepare(await seed(), { startFresh: true });
  assert.equal(r.status, "ready");
  assert.deepEqual(r.agentic, { available: false, reason: "agentic rollout flag is off" });
});

test("tutor-svc not configured → unavailable; the lesson still serves", { skip: SKIP }, async () => {
  delete process.env.TUTOR_SVC_URL;
  const r = await prepare(await seed(), { startFresh: true });
  assert.equal(r.status, "ready");
  assert.deepEqual(r.agentic, { available: false, reason: "tutor-svc unreachable" });
});
