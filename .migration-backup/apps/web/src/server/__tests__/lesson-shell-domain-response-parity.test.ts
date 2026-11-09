/**
 * BH-10 — the web-local fallback answer route and domain tasks (P8 and
 * every other banked domain).
 *
 * The decision is FAIL CLOSED. The web-local runtime has no domain scorer
 * (the banked / whole-learner scorer registries, the task-support
 * evaluators and the district-approval checks exist only in learning-svc),
 * so instead of grading `body.response` — which a domain surface sends as
 * `{}`, so every P8 answer that landed here read as WRONG — the route
 * refuses the attempt with a typed 409 `domain_task_requires_learning_svc`
 * (`retryable: false`, same envelope as its other typed 409s) and persists
 * nothing: no state change, no attempt row, no verdict receipt, nothing to
 * replay. The client renders that code as a neutral "not checked here"
 * status and keeps the learner's work (lib/lesson-shell/attemptSync.ts).
 *
 * Driven through the REAL route handler against PGlite, on REAL prepared
 * Nova sessions whose stored steps are then given a P8 `domainTask`
 * (COMP-ROUT@v1, the exemplar payload) — the shape learning-svc serves.
 * Both cases fail on the pre-BH-10 route, which answered 200 with a graded
 * verdict for every one of these requests.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";
import { UNSCORED_HERE_REFUSALS } from "../../lib/lesson-shell/attemptSync";
import { DOMAIN_TASK_REQUIRES_LEARNING_SVC } from "../services/lesson-shell/answerPersistence";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "bh10-domain-wren";
const ANSWER_RESULTS = ["correct", "incorrect", "support", "accepted", "recorded"];

/** The COMP-ROUT@v1 exemplar (packages/content-pack whole-learner-exemplars). */
const COMP_ROUT_TASK = {
  schema: "COMP-ROUT@v1",
  construct: "daily living",
  scored: true,
  payload: {
    mode: "sequence",
    steps: [
      { id: "a", label: "Choose materials" },
      { id: "b", label: "Put materials away" },
    ],
    mustPrecede: [["a", "b"]],
  },
};
const COMP_ROUT_RESPONSE = { schema: "COMP-ROUT@v1", value: { order: ["a", "b"] } };

type Envelope = {
  status: string;
  data?: Record<string, any>;
  error?: { code: string; message: string; ref: string; retryable?: boolean; attemptKey?: string; stepId?: string; schema?: string | null };
};

async function json(res: Response) {
  return res.json() as Promise<Envelope>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return { lesson: shell.lesson, state: shell.state };
}

/** Give ONE stored step a domain task, exactly as learning-svc would have served it. */
async function makeDomainTaskStep(sessionId: string, stepId: string) {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf, saveShell } = await import("../services/lesson-shell/store");
  const db = await getDb();
  const row = await getShellSession(db, sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  const steps = shell.lesson.steps.map((st) => (st.id === stepId ? ({ ...st, domainTask: COMP_ROUT_TASK } as Step) : st));
  await saveShell(db, sessionId, { ...shell, lesson: { ...shell.lesson, steps } });
}

async function eventsFor(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  return db.select().from(s.webLessonShellEvents).where(eq(s.webLessonShellEvents.sessionId, sessionId));
}

async function prepare(): Promise<{ sessionId: string; current: Step }> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  const sessionId = prepared.sessionId!;
  const { lesson, state } = await storedShell(sessionId);
  return { sessionId, current: lesson.steps[state.stepIndex]! };
}

function expectDomainRefusal(res: Response, body: Envelope, args: { attemptKey: string; stepId: string; schema: string | null }) {
  expect(res.status).toBe(409);
  expect(body.status).toBe("error");
  expect(body.data).toBeUndefined();
  expect(body.error).toMatchObject({
    code: DOMAIN_TASK_REQUIRES_LEARNING_SVC,
    ref: `AIVO-409-${DOMAIN_TASK_REQUIRES_LEARNING_SVC}`,
    retryable: false,
    attemptKey: args.attemptKey,
    stepId: args.stepId,
    schema: args.schema,
  });
  // Never a verdict in any disguise.
  expect(body.error).not.toHaveProperty("result");
  expect(body.error).not.toHaveProperty("receipt");
  expect(body.error).not.toHaveProperty("masteryDelta");
}

/** Nothing about the attempt reached the durable record: no state, no rows. */
async function expectNothingPersisted(sessionId: string, stepId: string, attemptKeys: string[], before: LessonShellState) {
  const { state } = await storedShell(sessionId);
  expect(state.stepIndex).toBe(before.stepIndex);
  expect(state.attempts).toBe(before.attempts);
  expect(state.outcomes).toEqual(before.outcomes);
  expect(state.applied[stepId]).toBeUndefined();
  expect(state.masteryEst).toBe(before.masteryEst);
  expect(state.stars).toBe(before.stars);
  const events = await eventsFor(sessionId);
  for (const key of attemptKeys) {
    // Engagement rows may carry no client key; an attempt's rows always do.
    expect(events.filter((e) => e.clientEventId === key || (e.clientEventId ?? "").startsWith(`${key}:`)), `rows under ${key}`).toEqual([]);
  }
  expect(events.filter((e) => e.stepId === stepId && e.eventType === "response_submitted"), `attempt rows on ${stepId}`).toEqual([]);
  expect(events.filter((e) => e.stepId === stepId && /^answer_/.test(e.eventType)), `verdict rows on ${stepId}`).toEqual([]);
}

let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-bh10-domain-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  // The prepare gate chain reads REAL rows: a learner with a grade, an
  // approved brain, a baseline. Free plan → Nova (core) is unlocked.
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Wren", lastName: "Domain", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("web fallback answer route: domainResponse parity (P8)", () => {
  it("the server's refusal code is the one the client renders as 'not checked here'", () => {
    expect(UNSCORED_HERE_REFUSALS).toContain(DOMAIN_TASK_REQUIRES_LEARNING_SVC);
  });

  it("a domain-task answer is refused with the typed 409 — never graded from body.response, nothing persisted, nothing to replay", async () => {
    const { sessionId, current } = await prepare();
    const before = (await storedShell(sessionId)).state;

    // 1. A domainResponse on an ORDINARY step: the request itself names a
    //    domain surface this runtime cannot score.
    const onPlainStep = await postAnswer(sessionId, {
      stepId: current.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-dom-1",
      domainResponse: COMP_ROUT_RESPONSE,
    });
    expectDomainRefusal(onPlainStep, await json(onPlainStep), { attemptKey: "bh10-dom-1", stepId: current.id, schema: "COMP-ROUT@v1" });

    // 2. The served step IS a domain task (what learning-svc would have
    //    served): the P8 surface's `{}` response + its domainResponse.
    await makeDomainTaskStep(sessionId, current.id);
    const onDomainStep = await postAnswer(sessionId, {
      stepId: current.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-dom-2",
      domainResponse: COMP_ROUT_RESPONSE,
    });
    expectDomainRefusal(onDomainStep, await json(onDomainStep), { attemptKey: "bh10-dom-2", stepId: current.id, schema: "COMP-ROUT@v1" });

    // 3. A plain acknowledgement on that domain-task step (a client without
    //    the surface) is refused too: the step's own schema is reported.
    const plainAck = await postAnswer(sessionId, {
      stepId: current.id,
      response: { acknowledged: true },
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-dom-3",
    });
    expectDomainRefusal(plainAck, await json(plainAck), { attemptKey: "bh10-dom-3", stepId: current.id, schema: "COMP-ROUT@v1" });

    // 4. Resending a refused key is refused identically: there is no
    //    committed verdict to replay and no key was spent.
    const resent = await postAnswer(sessionId, {
      stepId: current.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-dom-2",
      domainResponse: COMP_ROUT_RESPONSE,
    });
    expectDomainRefusal(resent, await json(resent), { attemptKey: "bh10-dom-2", stepId: current.id, schema: "COMP-ROUT@v1" });

    await expectNothingPersisted(sessionId, current.id, ["bh10-dom-1", "bh10-dom-2", "bh10-dom-3"], before);
  }, 120_000);

  it("a plain `response` on an ordinary step still scores and commits as before, and the refusal on the next (domain) step leaves that commit untouched", async () => {
    const { sessionId, current } = await prepare();

    const scored = await postAnswer(sessionId, {
      stepId: current.id,
      response: correctAnswerFor(current),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-plain-1",
    });
    expect(scored.status).toBe(200);
    const verdict = (await json(scored)).data!;
    expect(ANSWER_RESULTS).toContain(verdict.result);
    expect(typeof verdict.receipt?.receiptId).toBe("string");
    expect(verdict.receipt.attemptKey).toBe("bh10-plain-1");
    expect(verdict.replayed).toBe(false);
    const after = await storedShell(sessionId);
    expect(after.state.applied[current.id]).toBe("bh10-plain-1");
    const rows = await eventsFor(sessionId);
    expect(rows.some((e) => e.eventType === "response_submitted" && e.clientEventId === "bh10-plain-1")).toBe(true);
    expect(rows.some((e) => e.clientEventId === "bh10-plain-1:verdict")).toBe(true);

    // The lesson moved on (or completed): the step now on stage, served as a
    // domain task, is refused — and the ordinary attempt's receipt stands.
    const next = after.state.completedAt ? current : after.lesson.steps[after.state.stepIndex]!;
    if (!after.state.completedAt) {
      await makeDomainTaskStep(sessionId, next.id);
      const refused = await postAnswer(sessionId, {
        stepId: next.id,
        response: {},
        hintsUsed: 0,
        inputMode: "tap",
        clientEventId: "bh10-plain-2",
        domainResponse: COMP_ROUT_RESPONSE,
      });
      expectDomainRefusal(refused, await json(refused), { attemptKey: "bh10-plain-2", stepId: next.id, schema: "COMP-ROUT@v1" });
      await expectNothingPersisted(sessionId, next.id, ["bh10-plain-2"], after.state);
    }

    // The ordinary key replays its own receipt verbatim, never re-scored.
    const replay = await postAnswer(sessionId, {
      stepId: current.id,
      response: correctAnswerFor(current),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "bh10-plain-1",
    });
    expect(replay.status).toBe(200);
    const replayed = (await json(replay)).data!;
    expect(replayed.replayed).toBe(true);
    expect(replayed.receipt.receiptId).toBe(verdict.receipt.receiptId);
    expect(replayed.result).toBe(verdict.result);
  }, 120_000);
});
