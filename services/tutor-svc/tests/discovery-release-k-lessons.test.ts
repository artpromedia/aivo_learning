/**
 * Discovery release for tutor-svc's other learner learning surfaces: the
 * kindergarten lessons (K responses) and the tutor chat. Real routes over
 * real Postgres, the gate read through `discovery_brain_gate` (0433); the
 * brain read and the lesson-shell readiness check are stubbed clear, so the
 * discovery gate is the only thing standing between the learner and the
 * lesson. Synthetic learners only.
 *
 *   - an unmanaged K learner opens, reads and answers exactly as before;
 *   - once in discovery (managed, no approved revision) every K learner
 *     route — open, steps, answer, draft save/withdraw, skip, support
 *     evidence, complete — answers 409 discovery_review_required and records
 *     nothing; the eligibility probe and the receipt stay readable;
 *   - a tutor chat session is not started for a learner in discovery;
 *   - approved, the same learner's lesson opens and reads again.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { approveDiscovery, gateOf, manageDiscovery } from "./helpers/discovery-release.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const HELD = { error: "discovery_review_required", state: "missing_brain" };

let app: FastifyInstance;
let db: any;
let t: typeof import("@aivo/db");
let teardown: () => Promise<void>;
let auth: Record<string, unknown> = {};
const realFetch = globalThis.fetch;
let outbound: string[] = [];

before(async () => {
  if (SKIP) return;
  t = await import("@aivo/db");
  ({ db, teardown } = await t.provisionTestDatabase());
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  const { registerChatRoutes } = await import("../src/routes/chat.js");
  app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerKLessonRoutes(app, db, {
    async fetchBrainContext() {
      return { state: "usable", context: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    lessonShellGate: async () => ({ kind: "clear", source: "baseline_completed" }),
    speechEvalClient: { async getAttempt() { return { ok: false, code: "speech_eval_unavailable" }; } },
  });
  registerChatRoutes(app, db);
  await app.ready();
  // Anything the chat route would reach (brain, curriculum, ai-svc) is recorded and refused.
  globalThis.fetch = (async (input: any) => {
    outbound.push(String(input?.url ?? input));
    return new Response(JSON.stringify({ error: "unavailable in test" }), { status: 503, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await teardown?.();
});

async function kinder(label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `drk-${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "DRK Parent", role: "PARENT", email: `drk-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "DRK Kinder", role: "LEARNER", email: `drk-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "DRK Kinder", gradeLevel: "K" } as any).returning();
  return { tenantId: tenant.id as string, learnerId: learner.id as string, childUserId: child.id as string, parentId: parent.id as string };
}

async function call(method: "GET" | "POST" | "PUT", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any };
}
const stepUrl = (sessionId: string, stepId: string, tail: string) => `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(stepId)}/${tail}`;

async function answerRows(sessionId: string) {
  return db.select().from(t.tutorKStepAnswers).where(eq(t.tutorKStepAnswers.sessionId, sessionId));
}

test("K lessons: unmanaged as before, held in discovery with nothing recorded, served once approved", { skip: SKIP }, async () => {
  const k = await kinder("k");
  auth = { sub: k.childUserId, role: "LEARNER", tenantId: k.tenantId };

  // Not managed: the lesson opens and a step is answered exactly as before.
  assert.equal((await gateOf(db, k.tenantId, k.learnerId)).managed, false);
  const opened = await call("POST", "/api/tutor/k-lessons/open", { learnerId: k.learnerId, tutorKey: "nova" });
  assert.equal(opened.status, 200, JSON.stringify(opened.body).slice(0, 400));
  const sessionId: string = opened.body.sessionId;
  const steps: any[] = opened.body.steps;
  const choiceStep = steps.find((s) => s.choices?.length > 0 && !s.stepId.startsWith("reteach:"))!;
  assert.ok(choiceStep, "the lesson serves a choice step");
  const first = await call("POST", stepUrl(sessionId, choiceStep.stepId, "answer"), { taskId: choiceStep.taskId, taskVersion: choiceStep.taskVersion, choiceId: choiceStep.choices[0].id });
  assert.equal(first.status, 200, JSON.stringify(first.body).slice(0, 400));
  const answered = (await answerRows(sessionId)).length;

  // In discovery: every learner route is held and records nothing.
  await manageDiscovery(db, k.tenantId, k.learnerId);
  const held = async (label: string, res: Promise<{ status: number; body: any }>) => {
    const r = await res;
    assert.equal(r.status, 409, `${label}: ${JSON.stringify(r.body).slice(0, 300)}`);
    assert.deepEqual(r.body, HELD, label);
  };
  const other = steps.find((s) => s.stepId !== choiceStep.stepId && !s.stepId.startsWith("reteach:"))!;
  await held("open", call("POST", "/api/tutor/k-lessons/open", { learnerId: k.learnerId, tutorKey: "nova" }));
  await held("steps", call("GET", `/api/tutor/k-lessons/${sessionId}/steps`));
  await held("answer", call("POST", stepUrl(sessionId, other.stepId, "answer"), { taskId: other.taskId, taskVersion: other.taskVersion, choiceId: other.choices?.[0]?.id ?? "x" }));
  await held("draft", call("PUT", stepUrl(sessionId, other.stepId, "draft"), { taskId: other.taskId, taskVersion: other.taskVersion, baseRevision: 0, responseMode: "ink", artifactRef: { kind: "ink", scratchPadSessionId: `pad-${randomUUID()}`, artifactId: `art-${randomUUID()}`, artifactRevision: 1 } }));
  await held("draft withdraw", call("POST", stepUrl(sessionId, other.stepId, "draft/withdraw"), { taskId: other.taskId, taskVersion: other.taskVersion, baseRevision: 0 }));
  await held("skip", call("POST", stepUrl(sessionId, other.stepId, "skip")));
  await held("support evidence", call("POST", stepUrl(sessionId, other.stepId, "support-evidence"), {
    taskVersion: other.taskVersion, requested: [], applied: [], used: [], unavailable: [], unresolvedCount: 0,
  }));
  await held("complete", call("POST", `/api/tutor/k-lessons/${sessionId}/complete`));
  assert.equal((await answerRows(sessionId)).length, answered, "no answer, skip or draft recorded");
  const [session] = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.id, sessionId));
  assert.equal(session.completedAt, null, "not completed");
  const kSessions = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.learnerId, k.learnerId));
  assert.equal(kSessions.length, 1, "no new lesson opened");

  // Left open: the eligibility probe (serves no lesson) and the completion receipt.
  assert.equal((await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${k.learnerId}&tutorKey=nova`)).status, 200);
  assert.equal((await call("GET", `/api/tutor/k-lessons/${sessionId}/receipt`)).status, 200);

  // A tutor chat session is not started for a learner in discovery.
  outbound = [];
  await held("tutor chat start", call("POST", "/api/tutor/session/start", { learnerId: k.learnerId, tutorSku: "ADDON_TUTOR_MATH" }));
  assert.deepEqual(outbound, [], "no brain, curriculum or model call");
  const chatSessions = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.learnerId, k.learnerId));
  assert.equal(chatSessions.length, 1, "no chat session row");

  // Approved: the same learner's lesson reads and opens again.
  await approveDiscovery(db, k.tenantId, k.learnerId, { grade: "K" });
  const resumed = await call("GET", `/api/tutor/k-lessons/${sessionId}/steps`);
  assert.equal(resumed.status, 200, JSON.stringify(resumed.body).slice(0, 400));
  const reopened = await call("POST", "/api/tutor/k-lessons/open", { learnerId: k.learnerId, tutorKey: "nova" });
  assert.equal(reopened.status, 200, JSON.stringify(reopened.body).slice(0, 400));
});
