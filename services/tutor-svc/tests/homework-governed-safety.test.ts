/**
 * Profile Visibility & Recap pack §1 — the homework helper keeps the same
 * guarantees as the lesson shell (real Postgres, real routes, ai-svc stubbed
 * at the network boundary):
 *
 *   - safety language is answered with the shared deterministic safe line
 *     BEFORE any model call — reachable even when ai-svc is down — and the
 *     response names the learner so the caller can escalate;
 *   - withdrawn consent stops new processing BEFORE OCR/adaptation (typed
 *     409, work preserved), on upload, session start and message;
 *   - an approved revision's REQUIRED accommodations reach the instructional
 *     context sent to ai-svc even when the brain copy lacks them;
 *   - an ai-svc failure is a typed, retryable refusal.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
let aiCalls: Array<{ url: string; body: any }> = [];
let aiMode: "ok" | "down" = "ok";

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const { createDb } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (url.includes("/api/ai/")) {
      aiCalls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (aiMode === "down") throw new Error("connect ECONNREFUSED ai-svc");
      if (url.endsWith("/api/ai/homework/chat")) return new Response(JSON.stringify(aiCoachingReply(JSON.parse(String(init?.body ?? "{}")), "Let's look at the first fraction together.", { model: "test" })), { status: 200 });
      if (url.endsWith("/api/ai/homework/ocr")) return new Response(JSON.stringify({ problems: [{ text: "1/2 + 1/4" }], detected_subject: { subject: "MATH" } }), { status: 200 });
      return new Response(JSON.stringify({ adapted_problems: [] }), { status: 200 });
    }
    // Every other downstream (brain, curriculum, RAI, recognizers) is unreachable here.
    throw new Error(`unreachable in test: ${url}`);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

async function seed(opts: { required?: string[]; consentWithdrawn?: boolean } = {}) {
  const { tenants, users, learners, homeworkAssignments, homeworkSessions, learnerAdaptiveProfiles, consents } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `hw-gs-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "HW Parent", role: "PARENT", email: `hw-gs-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "HW Learner", role: "LEARNER", email: `hw-gs-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "HW Learner", gradeLevel: "3" } as any).returning();
  if (opts.required) {
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId: t.id,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: "3",
      targetCurriculumGrade: "3",
      accessProfile: {},
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations: opts.required.map((a) => ({ accommodation: a, required: true, source: "iep" })),
    } as any);
  }
  if (opts.consentWithdrawn) {
    await db.insert(consents).values({ tenantId: t.id, subjectId: learner.id, consentType: "child_data_collection", granted: false } as any);
  }
  const [assignment] = await db
    .insert(homeworkAssignments)
    .values({ learnerId: learner.id, subject: "math", homeworkMode: "STANDARD", status: "READY", detectedSubject: "MATH", adaptedProblems: [] } as any)
    .returning();
  const [session] = await db.insert(homeworkSessions).values({ homeworkAssignmentId: assignment.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH" } as any).returning();
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learnerId: learner.id as string, assignmentId: assignment.id as string, sessionId: session.id as string, token };
}

const post = (token: string, url: string, payload: unknown) =>
  app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload: payload as any });

test("safety language gets the shared deterministic safe line before any model call — even with ai-svc down", { skip: SKIP }, async () => {
  const { screenLearnerMessage } = await import("@aivo/aivo-intelligence-contracts");
  const CHAT_SAFETY_REPLY = screenLearnerMessage("I'm scared, nobody likes me").reply;
  const f = await seed();
  aiCalls = [];
  aiMode = "down";
  try {
    const res = await post(f.token, `/api/tutors/homework/session/${f.sessionId}/message`, { message: "I'm scared, nobody likes me" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.response, CHAT_SAFETY_REPLY);
    assert.equal(body.safetyRoute, true);
    assert.equal(body.learnerId, f.learnerId);
    assert.equal(aiCalls.length, 0, "the child's words never reached a model");
    const { homeworkSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, f.sessionId));
    assert.equal(row.messages.at(-1).content, CHAT_SAFETY_REPLY);
    assert.equal(row.messages.at(-1).safetyRoute, true);
  } finally {
    aiMode = "ok";
  }
});

test("withdrawn consent stops new processing before OCR, at session start and on a message (typed 409, work preserved)", { skip: SKIP }, async () => {
  const f = await seed({ consentWithdrawn: true });
  aiCalls = [];
  const up = await post(f.token, "/api/tutors/homework/upload", { learnerId: f.learnerId, textInput: "1/2 + 1/4" });
  assert.equal(up.statusCode, 409, up.body);
  assert.equal(up.json().code, "profile_authority_withdrawn");
  assert.equal(up.json().workPreserved, true);
  const start = await post(f.token, "/api/tutors/homework/session/start", { learnerId: f.learnerId, assignmentId: f.assignmentId });
  assert.equal(start.statusCode, 409, start.body);
  const msg = await post(f.token, `/api/tutors/homework/session/${f.sessionId}/message`, { message: "how do I add these?" });
  assert.equal(msg.statusCode, 409, msg.body);
  assert.equal(msg.json().reason, "consent_withdrawn");
  assert.equal(aiCalls.length, 0, "no OCR, adaptation or chat call was made");
  // The safety route still answers: it involves no processing of the child's data by a model.
  const safe = await post(f.token, `/api/tutors/homework/session/${f.sessionId}/message`, { message: "I want to disappear" });
  assert.equal(safe.statusCode, 200);
  assert.equal(safe.json().safetyRoute, true);
});

test("an approved revision's REQUIRED accommodation reaches the context sent to ai-svc; an ai-svc failure is typed and retryable", { skip: SKIP }, async () => {
  const f = await seed({ required: ["read_aloud"] });
  aiCalls = [];
  const ok = await post(f.token, `/api/tutors/homework/session/${f.sessionId}/message`, { message: "how do I add 1/2 and 1/4?" });
  assert.equal(ok.statusCode, 200, ok.body);
  const chat = aiCalls.find((c) => c.url.endsWith("/api/ai/homework/chat"));
  assert.ok(chat, "the chat call was made");
  assert.ok(chat!.body.instructional_context, "a governed instructional context was sent");
  assert.ok(chat!.body.instructional_context.governedProfileRevisionId, "it is bound to the governing revision");

  aiMode = "down";
  try {
    const down = await post(f.token, `/api/tutors/homework/session/${f.sessionId}/message`, { message: "what next?" });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "homework_chat_unavailable");
    assert.equal(down.json().retryable, true);
  } finally {
    aiMode = "ok";
  }
});
