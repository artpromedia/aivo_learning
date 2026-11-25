/**
 * Discovery release for the Homework Helper (owner decision: a learner has no
 * access to learning until discovery is complete, and the homework helper
 * stays behind discovery). The real homework routes on real Postgres, the
 * gate read through `discovery_brain_gate` (migration 0433), ai-svc stubbed
 * at the fetch boundary (no model is involved):
 *
 *   - a learner with no discovery registry row (an existing learner) is
 *     served exactly as before;
 *   - a learner in discovery (managed, no approved revision) is answered
 *     409 { error: "discovery_review_required", state: "missing_brain" } on
 *     every learner homework route — upload (an idempotent replay included),
 *     correction, confirmation, session start/resume, state read and patch,
 *     message (a replayed turn included), work read/save/rebind, solution
 *     reveal and completion — with no recognizer, adaptation or chat call,
 *     no new assignment or session, no stored turn, no completion;
 *   - the adult history reads left open still answer;
 *   - the same learner, once the discovery is approved, is served again;
 *   - a gate that cannot be read serves nothing (503
 *     discovery_release_unavailable) and calls no model.
 *
 * The Postgres cases are skipped when DATABASE_URL is unset (and fail under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";
import { approveDiscovery, gateOf, manageDiscovery } from "./helpers/discovery-release.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const HELD = { error: "discovery_review_required", state: "missing_brain" };
const PLUS = "What is 7 + 3?";
const KEYS: Record<string, string> = { [PLUS]: "10", "What is 9 - 4?": "5" };

let app: FastifyInstance;
/** The same routes over a database whose discovery gate read always fails. */
let brokenGateApp: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
/** Every call that reached the stubbed ai-svc, by endpoint. */
let aiCalls: string[] = [];

function isGateQuery(query: unknown): boolean {
  const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
}

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  const brokenDb = new Proxy(db, {
    get(target, prop) {
      if (prop === "execute") {
        return (query: unknown) => (isGateQuery(query) ? Promise.reject(new Error("gate read failed")) : target.execute(query));
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  brokenGateApp = Fastify();
  registerHomeworkRoutes(brokenGateApp, brokenDb);
  await brokenGateApp.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const sent = init?.body ? JSON.parse(String(init.body)) : null;
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/api/ai/homework/ocr")) {
      aiCalls.push("ocr");
      const problems = [{ number: 1, problem_text: sent.text_input, confidence: 1, confidence_source: "typed", needs_confirmation: false }];
      return json({ problems, raw_text: sent.text_input, detected_subject: { subject: "MATH", confidence: 0.9 }, confirm_threshold: 0.8 });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      aiCalls.push("adapt");
      return json({
        adapted_problems: sent.extracted_problems.map((p: any) => ({
          problem_number: p.number,
          original: p.problem_text,
          adapted: p.problem_text,
          choices: [],
          expected_answer: KEYS[p.problem_text] ?? null,
        })),
      });
    }
    if (url.endsWith("/api/ai/homework/chat")) {
      aiCalls.push("chat");
      return json(aiCoachingReply(sent, "What is the question asking you to find?"));
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await brokenGateApp?.close();
  await dbm.closeDb(db);
});

beforeEach(() => {
  aiCalls = [];
});

interface Who {
  tenantId: string;
  learnerId: string;
  token: string;
}

async function family(label: string): Promise<Who> {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `drg-${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "DRG Parent", role: "PARENT", email: `drg-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "DRG Learner", role: "LEARNER", email: `drg-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "DRG Learner", gradeLevel: "3" } as any).returning();
  // Service-role tokens as in tests/c18-homework-work.test.ts: access is
  // decided by the subject, and the plan and meter gates (their own suites)
  // are not in the way. The discovery gate holds for every caller.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  return { tenantId: t.id, learnerId: learner.id, token };
}

const callOn = async (target: FastifyInstance, token: string, method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: unknown, headers: Record<string, string> = {}) => {
  const res = await target.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...headers }, ...(payload === undefined ? {} : { payload: payload as any }) });
  return { status: res.statusCode, body: res.json() as any };
};
const call = (token: string, method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: unknown, headers: Record<string, string> = {}) =>
  callOn(app, token, method, url, payload, headers);

const upload = (w: Who, text = PLUS, headers: Record<string, string> = {}) =>
  call(w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, textInput: text, mimeType: "text/plain" }, headers);
const start = (w: Who, assignmentId: string, extra: Record<string, unknown> = {}) =>
  call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId, ...extra });
const say = (w: Who, sessionId: string, message: string, extra: Record<string, unknown> = {}) =>
  call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/message`, { message, currentProblemNumber: 1, ...extra });

async function sessionRows(assignmentId: string) {
  return db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.homeworkAssignmentId, assignmentId));
}
async function assignmentRows(learnerId: string) {
  return db.select().from(dbm.homeworkAssignments).where(orm.eq(dbm.homeworkAssignments.learnerId, learnerId));
}

/** A typed question, a session on it and one coached turn — served while the learner is not managed. */
async function workedSession(w: Who, idempotencyKey: string) {
  const up = await upload(w, PLUS, { "idempotency-key": idempotencyKey });
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const assignmentId: string = up.body.assignment.id;
  const started = await start(w, assignmentId);
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  const sessionId: string = started.body.sessionId;
  const turn = await say(w, sessionId, "I think I add them", { clientEventId: "turn-1" });
  assert.equal(turn.status, 200, JSON.stringify(turn.body).slice(0, 300));
  return { assignmentId, sessionId };
}

test("a learner with no discovery registry row is served exactly as before", { skip: SKIP }, async () => {
  const w = await family("unmanaged");
  assert.equal((await gateOf(db, w.tenantId, w.learnerId)).managed, false);
  const { assignmentId, sessionId } = await workedSession(w, "drg-unmanaged-upload");
  assert.deepEqual(aiCalls.filter((c) => c !== "adapt"), ["ocr", "chat"]);
  const state = await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`);
  assert.equal(state.status, 200);
  assert.equal(state.body.assignmentId, assignmentId);
  const work = await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/work`);
  assert.equal(work.status, 200);
  const done = await call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
  assert.equal(done.body.status, "completed");
});

test("a learner in discovery is held on every homework route, nothing is generated or written, and is served once approved", { skip: SKIP }, async () => {
  const w = await family("managed");
  const UPLOAD_KEY = "drg-managed-upload";
  const { assignmentId, sessionId } = await workedSession(w, UPLOAD_KEY);

  // The learner enters managed discovery: in the registry, no approved revision.
  await manageDiscovery(db, w.tenantId, w.learnerId);
  const gate = await gateOf(db, w.tenantId, w.learnerId);
  assert.deepEqual([gate.managed, gate.active_revision_id], [true, null]);

  aiCalls = [];
  const assignmentsBefore = await assignmentRows(w.learnerId);
  const [sessionBefore] = await sessionRows(assignmentId);
  const held = async (label: string, res: Promise<{ status: number; body: any }>) => {
    const r = await res;
    assert.equal(r.status, 409, `${label}: ${JSON.stringify(r.body).slice(0, 300)}`);
    assert.deepEqual(r.body, HELD, label);
  };

  // The idempotent replay of the upload served before the hold is held too.
  await held("upload replay", upload(w, PLUS, { "idempotency-key": UPLOAD_KEY }));
  await held("upload", upload(w, "What is 9 - 4?"));
  await held("correction", call(w.token, "POST", `/api/tutors/homework/${assignmentId}/correction`, {
    learnerId: w.learnerId, expectedVersion: 1, questionEdits: [{ questionIndex: 0, text: "What is 9 - 4?" }],
  }));
  await held("confirmation", call(w.token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId: w.learnerId, expectedVersion: 1, all: true }));
  await held("session resume", start(w, assignmentId));
  await held("session start", start(w, assignmentId, { forceNew: true }));
  await held("state read", call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`));
  await held("state patch", call(w.token, "PATCH", `/api/tutors/homework/session/${sessionId}/state`, { currentProblemNumber: 1, clientRevision: 1 }));
  // The stored turn is not replayed, and a new one reaches no model.
  await held("message replay", say(w, sessionId, "I think I add them", { clientEventId: "turn-1" }));
  await held("message", say(w, sessionId, "Give me the answer"));
  await held("work read", call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/work`));
  await held("work save", call(w.token, "PUT", `/api/tutors/homework/session/${sessionId}/work`, {
    itemNumber: 1, questionRevision: 1, baseRevision: 0, value: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "s1", text: "7 and 3" }] },
  }));
  await held("work rebind", call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/work/rebind`, { itemNumber: 1, questionRevision: 1, baseRevision: 0 }));
  await held("solution reveal", call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/solution-reveal`, { itemNumber: 1 }));
  await held("complete", call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/complete`, {}));

  // Nothing generated, nothing written.
  assert.deepEqual(aiCalls, [], "no recognizer, adaptation or chat call");
  const assignmentsAfter = await assignmentRows(w.learnerId);
  assert.equal(assignmentsAfter.length, assignmentsBefore.length, "no new assignment");
  assert.equal(assignmentsAfter[0].currentVersion, assignmentsBefore[0].currentVersion, "no correction");
  const sessionsAfter = await sessionRows(assignmentId);
  assert.equal(sessionsAfter.length, 1, "no new session");
  assert.deepEqual(sessionsAfter[0].messages, sessionBefore.messages, "no stored turn");
  assert.deepEqual(sessionsAfter[0].runtimeState, sessionBefore.runtimeState, "no work, phase or reveal written");
  assert.equal(sessionsAfter[0].endedAt, null, "not completed");

  // Left open: the static capability probe and the adult history reads.
  assert.equal((await call(w.token, "GET", `/api/tutors/homework/capabilities?learnerId=${w.learnerId}`)).status, 200);
  const list = await call(w.token, "GET", `/api/tutors/homework/learner/${w.learnerId}`);
  assert.deepEqual([list.status, list.body.assignments.length], [200, 1]);
  assert.equal((await call(w.token, "GET", `/api/tutors/homework/${assignmentId}`)).status, 200);

  // Discovery approved: the same learner is served again.
  const revision = await approveDiscovery(db, w.tenantId, w.learnerId);
  assert.equal((await gateOf(db, w.tenantId, w.learnerId)).active_revision_id, revision);
  const state = await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`);
  assert.equal(state.status, 200, JSON.stringify(state.body).slice(0, 300));
  assert.equal(state.body.sessionId, sessionId);
  const turn = await say(w, sessionId, "Is it ten?");
  assert.equal(turn.status, 200, JSON.stringify(turn.body).slice(0, 300));
  // (The approved profile can re-adapt the problems first; the turn itself is coached.)
  assert.deepEqual(aiCalls.filter((c) => c !== "adapt"), ["chat"]);
  const next = await upload(w, "What is 9 - 4?");
  assert.equal(next.status, 200, JSON.stringify(next.body).slice(0, 300));
  const done = await call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
  assert.equal(done.body.status, "completed");
});

test("a gate that cannot be read serves nothing: 503 discovery_release_unavailable, no model call", { skip: SKIP }, async () => {
  const w = await family("broken-gate");
  const { sessionId, assignmentId } = await workedSession(w, "drg-broken-upload");
  aiCalls = [];
  const refused = async (label: string, res: Promise<{ status: number; body: any }>) => {
    const r = await res;
    assert.equal(r.status, 503, `${label}: ${JSON.stringify(r.body).slice(0, 300)}`);
    assert.deepEqual(r.body, { error: "Learning could not be opened right now. Please try again.", code: "discovery_release_unavailable", retryable: true }, label);
  };
  await refused("upload", callOn(brokenGateApp, w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, textInput: "What is 9 - 4?", mimeType: "text/plain" }));
  await refused("start", callOn(brokenGateApp, w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId }));
  await refused("message", callOn(brokenGateApp, w.token, "POST", `/api/tutors/homework/session/${sessionId}/message`, { message: "help", currentProblemNumber: 1 }));
  await refused("state", callOn(brokenGateApp, w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`));
  assert.deepEqual(aiCalls, []);
  assert.equal((await assignmentRows(w.learnerId)).length, 1);
});
