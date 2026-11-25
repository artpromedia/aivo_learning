/**
 * IX04 — tutor-svc producer of the completion-only LMS activity event.
 *
 * The web app completes homework-help sessions through tutor-svc's
 * POST /api/tutors/homework/session/:sessionId/complete. That route must:
 *
 *   - commit ONE `homework.session.completed` outbox row (audience
 *     integration-svc, /internal/lms/events, sourceService tutor-svc, key
 *     lms:homework.session.completed:<sessionId>, onConflictDoNothing on the
 *     key) in the SAME transaction as the session + assignment completion
 *     writes; an outbox failure commits neither (503, retryable) and the
 *     retry lands both exactly once; a replay adds nothing;
 *   - build the payload from the verified session/learner rows only (tenant,
 *     learner, homework assignment, tutor slug) — never the request body —
 *     with NO score, count, subject, problem text or profile data, even when
 *     those rows carry them;
 *   - produce a body integration-svc's own parser (parseLmsActivityEvent,
 *     imported by relative path) accepts as a completion-only homework event.
 *
 * And tutor-svc's outbox drain must route integration-svc rows with the
 * internal-service headers, retry 5xx/429/network, dead-letter other 4xx,
 * and fail closed (no localhost default) in production without
 * INTEGRATION_SVC_URL.
 *
 * Hermetic: real routes on a bare Fastify app, a fake drizzle handle with
 * real transaction staging semantics (writes reach `committed` only when the
 * transaction callback resolves), fetch stubbed at the boundary.
 */
import { test, describe, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { adaptiveEventOutbox, homeworkAssignments, homeworkSessions, learners } from "@aivo/db";
import {
  HOMEWORK_LMS_ACTIVITY_KEYS,
  HOMEWORK_LMS_PAYLOAD_KEYS,
  LMS_ACTIVITY_EVENT_SCHEMA,
  buildHomeworkCompletedLmsPayload,
  emitHomeworkCompletedLmsEvent,
  findForbiddenLmsField,
  homeworkLmsIdempotencyKey,
  tutorSlugForTutorSku,
} from "../src/lib/lms-activity-event.js";
import {
  TUTOR_OUTBOX_CLAIM_LEASE_MS,
  deliverTutorOutboxRow,
  drainTutorOutboxOnce,
  integrationSvcBaseUrl,
  isRetryableDeliveryStatus,
  tutorOutboxDrainEnabled,
} from "../src/lib/outbox-drain.js";
// The intake's own reader — the producer's payload must pass it unchanged.
import {
  LMS_ACTIVITY_EVENT_SCHEMA as INTAKE_SCHEMA,
  findForbiddenField as intakeFindForbiddenField,
  parseLmsActivityEvent,
} from "../../integration-svc/src/passback/event.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";
const OTHER_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_LEARNER = "77777777-7777-4777-8777-777777777777";
const OTHER_ASSIGNMENT = "88888888-8888-4888-8888-888888888888";

const PROBLEM_TEXT = "Maya has 6 bags of 7 apples. How many apples?";
const EXTRACTED_TEXT = "Worksheet 4 — Maya Lopez — fractions";

/** Session row as stored, deliberately carrying everything that must NOT reach an LMS. */
function sessionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: HW_SESSION,
    homeworkAssignmentId: ASSIGNMENT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    messages: [
      { role: "user", content: PROBLEM_TEXT, timestamp: new Date().toISOString() },
      { role: "assistant", content: "Think of 6 groups of 7.", problemNumber: "1" },
    ],
    runtimeState: {
      accommodations: ["extended_time", "read_aloud"],
      functioningLevel: "EMERGING",
      iepGoals: ["count to 50"],
      sensoryProfile: { noise: "low" },
    },
    completionQuality: "0.67",
    problemsAttempted: 3,
    problemsCompleted: 2,
    curriculumProvenance: { gradeBand: "3-5", deliveryLevel: "grade-2" },
    startedAt: new Date(Date.now() - 600_000),
    endedAt: null,
    ...overrides,
  };
}

function assignmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ASSIGNMENT,
    learnerId: LEARNER,
    subject: "math",
    detectedSubject: "MATH",
    status: "IN_PROGRESS",
    homeworkMode: "EMERGING",
    extractedText: EXTRACTED_TEXT,
    extractedProblems: [{ number: 1, text: PROBLEM_TEXT }],
    adaptedProblems: [
      {
        problem_number: 1,
        original: PROBLEM_TEXT,
        adapted: PROBLEM_TEXT,
        expected_answer: "forty-two",
        accommodation_notes: "read aloud; allow counters",
      },
    ],
    instructionalContext: {
      deliveryBand: "K-2",
      gradeBand: "3-5",
      enrolledGrade: 4,
      accommodations: ["extended_time"],
    },
    ...overrides,
  };
}

function learnerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LEARNER,
    tenantId: TENANT,
    parentId: PARENT,
    userId: LEARNER,
    name: "Maya Lopez",
    gradeLevel: 4,
    functioningLevel: "EMERGING",
    ...overrides,
  };
}

// ── fake drizzle db with transaction staging ────────────────────────────────

interface Write {
  kind: "insert" | "update";
  table: unknown;
  values: any;
  /** 0 = outside any transaction; otherwise the transaction's ordinal. */
  txId: number;
  conflictTarget?: unknown;
}

interface FakeDbOptions {
  session?: Record<string, unknown> | null;
  assignment?: Record<string, unknown> | null;
  learner?: Record<string, unknown> | null;
  /** Reject this many outbox inserts (at execution, like a real driver). */
  failOutboxInserts?: number;
}

function chain(rows: unknown[]) {
  const p = Promise.resolve(rows);
  const c: any = {
    where: () => c,
    limit: () => c,
    orderBy: () => c,
    innerJoin: () => c,
    leftJoin: () => c,
    for: () => c,
    then: p.then.bind(p),
    catch: p.catch.bind(p),
    finally: p.finally.bind(p),
  };
  return c;
}

function makeDb(opts: FakeDbOptions = {}) {
  const committed: Write[] = [];
  const committedKeys = new Set<string>();
  let failuresLeft = opts.failOutboxInserts ?? 0;
  let txSeq = 0;
  const session = opts.session === undefined ? sessionRow() : opts.session;
  const assignment = opts.assignment === undefined ? assignmentRow() : opts.assignment;
  const learner = opts.learner === undefined ? learnerRow() : opts.learner;
  const rowsFor = (table: unknown): unknown[] => {
    if (table === homeworkSessions) return session ? [session] : [];
    if (table === homeworkAssignments) return assignment ? [assignment] : [];
    if (table === learners) return learner ? [learner] : [];
    return [];
  };

  const handle = (sink: Write[], keys: Set<string>, txId: number): any => ({
    select: () => ({ from: (table: unknown) => chain(rowsFor(table)) }),
    update(table: unknown) {
      return {
        set(values: any) {
          sink.push({ kind: "update", table, values, txId });
          const p = Promise.resolve(undefined);
          return {
            where: () => ({ then: p.then.bind(p), catch: p.catch.bind(p), returning: async () => [] }),
          };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(values: any) {
          const run = async (conflictTarget?: unknown) => {
            if (table === adaptiveEventOutbox) {
              if (failuresLeft > 0) {
                failuresLeft -= 1;
                throw new Error("synthetic outbox failure");
              }
              if (committedKeys.has(values.idempotencyKey) || keys.has(values.idempotencyKey)) return [];
              keys.add(values.idempotencyKey);
            }
            sink.push({ kind: "insert", table, values, txId, conflictTarget });
            return [{ id: "row-1", ...values }];
          };
          // Executes once, when awaited (like a drizzle query builder).
          let executed: Promise<unknown[]> | null = null;
          const exec = (conflictTarget?: unknown) => (executed ??= run(conflictTarget));
          return {
            onConflictDoNothing: (cfg?: { target?: unknown }) => ({ returning: () => exec(cfg?.target) }),
            returning: () => exec(),
            then: (res: any, rej: any) => exec().then(res, rej),
            catch: (rej: any) => exec().catch(rej),
          };
        },
      };
    },
    execute: withUnmanagedDiscovery(async () => ({ rows: [] })),
  });

  const db: any = handle(committed, committedKeys, 0);
  db.transaction = async (fn: (tx: unknown) => Promise<unknown>) => {
    const staged: Write[] = [];
    const stagedKeys = new Set<string>();
    const result = await fn(handle(staged, stagedKeys, ++txSeq)); // throw → staged discarded
    committed.push(...staged);
    for (const k of stagedKeys) committedKeys.add(k);
    return result;
  };
  return { db, committed };
}

const outboxRows = (writes: Write[]) => writes.filter((w) => w.kind === "insert" && w.table === adaptiveEventOutbox);
const sessionCompletions = (writes: Write[]) =>
  writes.filter((w) => w.kind === "update" && w.table === homeworkSessions && w.values?.endedAt instanceof Date);
const assignmentCompletions = (writes: Write[]) =>
  writes.filter((w) => w.kind === "update" && w.table === homeworkAssignments && w.values?.status === "COMPLETED");

function allKeys(value: unknown, out: string[] = []): string[] {
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out.push(k);
    allKeys(v, out);
  }
  return out;
}

/** Completion only, allowlisted keys only, nothing the session/assignment/learner rows carried. */
function assertCompletionOnly(payload: any) {
  assert.equal(findForbiddenLmsField(payload), null);
  assert.equal(intakeFindForbiddenField(payload), null, "the intake's own scan finds nothing");
  for (const k of Object.keys(payload)) {
    assert.ok((HOMEWORK_LMS_PAYLOAD_KEYS as readonly string[]).includes(k), `top-level key ${k} is not allowlisted`);
  }
  for (const k of Object.keys(payload.activity ?? {})) {
    assert.ok((HOMEWORK_LMS_ACTIVITY_KEYS as readonly string[]).includes(k), `activity key ${k} is not allowlisted`);
  }
  const keys = allKeys(payload);
  for (const k of [
    "masteryScore", "skillMastery", "masteryBasis", "score", "scoreGiven", "completionQuality",
    "problemsAttempted", "problemsCompleted", "problemsCorrect", "hintsUsed", "durationSeconds", "xpEarned",
    "accommodations", "functioningLevel", "iepGoals", "sensoryProfile", "runtimeState", "homeworkMode",
    "instructionalContext", "curriculumProvenance", "gradeBand", "deliveryLevel", "deliveryBand", "enrolledGrade",
    "messages", "extractedText", "extractedProblems", "adaptedProblems", "expected_answer",
    "subject", "detectedSubject", "tutorSku", "name", "gradeLevel", "lmsAssignmentId",
  ]) {
    assert.ok(!keys.includes(k), `${k} must not reach an LMS`);
  }
  const text = JSON.stringify(payload);
  for (const leaked of [PROBLEM_TEXT, EXTRACTED_TEXT, "Maya", "EMERGING", "extended_time", "math", "MATH", "forty-two", "counters"]) {
    assert.ok(!text.includes(leaked), `payload leaks ${leaked}`);
  }
}

let security: typeof import("@aivo/security");
let learnerToken: string;
let parentToken: string;
const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };

before(async () => {
  security = await import("@aivo/security");
  await security.initKeys();
  learnerToken = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
  parentToken = await security.signJWT({ sub: PARENT, role: "PARENT" });
  // No network from the route under test (usage/audit run on the fake db).
  globalThis.fetch = (async () => new Response("{}", { status: 404 })) as unknown as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
});

afterEach(() => {
  for (const k of ["INTEGRATION_SVC_URL", "NODE_ENV", "INTERNAL_SERVICE_TOKEN"]) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

async function appFor(db: any): Promise<FastifyInstance> {
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  const app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  return app;
}

function complete(app: FastifyInstance, token = learnerToken, payload: Record<string, unknown> = {}) {
  return app.inject({
    method: "POST",
    url: `/api/tutors/homework/session/${HW_SESSION}/complete`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

// ── the complete route ──────────────────────────────────────────────────────

describe("IX04 tutor-svc homework complete → homework.session.completed (completion only)", () => {
  test("one completion commits exactly one outbox row with the exact allowlisted payload, in the completion's transaction", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    const res = await complete(app);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().status, "completed");

    const rows = outboxRows(committed);
    assert.equal(rows.length, 1);
    const row = rows[0]!;
    assert.equal(row.values.audience, "integration-svc");
    assert.equal(row.values.targetPath, "/internal/lms/events");
    assert.equal(row.values.eventType, "homework.session.completed");
    assert.equal(row.values.sourceService, "tutor-svc");
    assert.equal(row.values.aggregateType, "homework_session");
    assert.equal(row.values.aggregateId, HW_SESSION);
    assert.equal(row.values.idempotencyKey, `lms:homework.session.completed:${HW_SESSION}`);
    assert.equal(row.values.tenantId, TENANT);
    assert.equal(row.values.learnerId, LEARNER);
    assert.equal(row.conflictTarget, adaptiveEventOutbox.idempotencyKey, "insert is onConflictDoNothing on the idempotency key");

    // Same transaction as the session + assignment completion writes.
    const [sessionWrite] = sessionCompletions(committed);
    const [assignmentWrite] = assignmentCompletions(committed);
    assert.ok(sessionWrite && assignmentWrite);
    assert.ok(row.txId > 0, "the outbox row is written inside a transaction");
    assert.equal(sessionWrite.txId, row.txId);
    assert.equal(assignmentWrite.txId, row.txId);

    // The exact payload — occurredAt is the completion time written to ended_at.
    assert.deepEqual(row.values.payload, {
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: HW_SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      occurredAt: (sessionWrite.values.endedAt as Date).toISOString(),
      activity: { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "nova" },
      completion: "completed",
    });
    assertCompletionOnly(row.values.payload);
    await app.close();
  });

  test("forbidden fields never appear even though the session, assignment and learner rows carry them; body fields are ignored", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    // A parent completes it and the body tries to steer tenant, learner,
    // assignment, tutor and score — none of it may reach the event.
    const res = await complete(app, parentToken, {
      tenantId: OTHER_TENANT,
      learnerId: OTHER_LEARNER,
      homeworkAssignmentId: OTHER_ASSIGNMENT,
      tutorSlug: "sage",
      masteryScore: 1,
      accommodations: ["extended_time"],
      problemsAttempted: 3,
      problemsCompleted: 3,
    });
    assert.equal(res.statusCode, 200, res.body);
    const [row] = outboxRows(committed);
    assert.ok(row);
    const payload = row.values.payload;
    assert.equal(payload.tenantId, TENANT, "tenant from the verified learner row");
    assert.equal(payload.learnerId, LEARNER, "learner from the stored session");
    assert.equal(row.values.tenantId, TENANT);
    assert.equal(row.values.learnerId, LEARNER);
    assert.deepEqual(payload.activity, { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "nova" });
    assertCompletionOnly(payload);
    // C1: the posted counts land on the session row only as a self-report
    // inside completion_evidence (clamped to the assignment's one problem);
    // the counters are counted from the service's own records, which hold no
    // submitted work here. (This used to assert problemsCompleted === 3.)
    const completion = sessionCompletions(committed)[0]!.values;
    assert.equal(completion.problemsCompleted, 0);
    assert.equal(completion.problemsAttempted, 0);
    assert.equal(completion.completionEvidence.basis, "server_events");
    assert.equal(completion.completionEvidence.selfReportedDone, 1);
    assert.equal(completion.completionEvidence.verifiedAttempts, 0);
    assert.equal(res.json().xpEarned, 0);
    await app.close();
  });

  test("a replayed complete adds no second outbox row", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    assert.equal((await complete(app)).statusCode, 200);
    const first = outboxRows(committed)[0]!.values.payload;
    const again = await complete(app);
    assert.equal(again.statusCode, 200, again.body);
    assert.equal(outboxRows(committed).length, 1, "the idempotency key absorbs the replay");
    assert.deepEqual(outboxRows(committed)[0]!.values.payload, first, "the first completion's event stands");
    assert.equal(homeworkLmsIdempotencyKey(HW_SESSION), `lms:homework.session.completed:${HW_SESSION}`);
    await app.close();
  });

  test("an outbox failure rolls back the completion (503, retryable); the retry lands both exactly once", async () => {
    const { db, committed } = makeDb({ failOutboxInserts: 1 });
    const app = await appFor(db);
    const crash = await complete(app);
    assert.equal(crash.statusCode, 503, crash.body);
    assert.deepEqual(crash.json(), {
      error: "Homework completion failed",
      code: "homework_completion_unavailable",
      retryable: true,
    });
    assert.equal(outboxRows(committed).length, 0);
    assert.equal(sessionCompletions(committed).length, 0, "session completion rolled back");
    assert.equal(assignmentCompletions(committed).length, 0, "assignment completion rolled back");

    const retry = await complete(app);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(outboxRows(committed).length, 1);
    assert.equal(sessionCompletions(committed).length, 1);
    assert.equal(assignmentCompletions(committed).length, 1);
    await app.close();
  });

  test("tutor slug falls back to the assignment's subject tutor; no tutor → homework assignment id only", async () => {
    {
      const { db, committed } = makeDb({ session: sessionRow({ tutorSku: null }), assignment: assignmentRow({ detectedSubject: "SCIENCE", subject: "science" }) });
      const app = await appFor(db);
      assert.equal((await complete(app)).statusCode, 200);
      assert.deepEqual(outboxRows(committed)[0]!.values.payload.activity, { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "spark" });
      await app.close();
    }
    {
      const { db, committed } = makeDb({ session: sessionRow({ tutorSku: null }), assignment: assignmentRow({ detectedSubject: "OTHER", subject: "art" }) });
      const app = await appFor(db);
      assert.equal((await complete(app)).statusCode, 200);
      assert.deepEqual(outboxRows(committed)[0]!.values.payload.activity, { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "muse" });
      await app.close();
    }
    {
      const { db, committed } = makeDb({ session: sessionRow({ tutorSku: null }), assignment: assignmentRow({ detectedSubject: "OTHER", subject: "other" }) });
      const app = await appFor(db);
      assert.equal((await complete(app)).statusCode, 200);
      const payload = outboxRows(committed)[0]!.values.payload;
      assert.deepEqual(payload.activity, { homeworkAssignmentId: ASSIGNMENT });
      assertCompletionOnly(payload);
      await app.close();
    }
  });

  test("a session whose learner has no tenant row still completes but enqueues nothing", async () => {
    const { db, committed } = makeDb({ learner: null });
    const app = await appFor(db);
    const res = await complete(app); // the learner's own token: ownership needs no learner row
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(sessionCompletions(committed).length, 1);
    assert.equal(outboxRows(committed).length, 0);
    await app.close();
  });

  test("the committed payload passes integration-svc's parseLmsActivityEvent as a completion-only homework event", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    assert.equal((await complete(app)).statusCode, 200);
    const payload = outboxRows(committed)[0]!.values.payload;
    assert.equal(LMS_ACTIVITY_EVENT_SCHEMA, INTAKE_SCHEMA);
    // Through a JSON round trip, exactly as the drain sends it.
    const parsed = parseLmsActivityEvent(JSON.parse(JSON.stringify(payload)));
    assert.equal(parsed.ok, true, JSON.stringify(parsed));
    if (!parsed.ok) return;
    assert.equal(parsed.event.eventType, "homework.session.completed");
    assert.equal(parsed.event.sourceEventId, HW_SESSION);
    assert.equal(parsed.event.tenantId, TENANT);
    assert.equal(parsed.event.learnerId, LEARNER);
    assert.equal(parsed.event.occurredAt.toISOString(), payload.occurredAt);
    assert.deepEqual(parsed.event.activity, { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "nova" });
    assert.equal(parsed.event.masteryScore, undefined);
    assert.equal(parsed.event.skillMastery, undefined);
    assert.equal(parsed.event.masteryBasis, undefined);
    // Sanity: the intake would refuse a homework event carrying a score.
    const scored = parseLmsActivityEvent({ ...payload, masteryScore: 1 });
    assert.deepEqual(scored, { ok: false, status: 400, error: "invalid_event", field: "masteryScore" });
    await app.close();
  });
});

// ── builder / emitter ───────────────────────────────────────────────────────

describe("IX04 tutor-svc LMS payload builder", () => {
  const facts = { sessionId: HW_SESSION, tenantId: TENANT, learnerId: LEARNER, occurredAt: new Date("2026-10-26T10:00:00Z") };

  test("extra fields handed to the builder never survive; non-id activity values are dropped", () => {
    const p = buildHomeworkCompletedLmsPayload({
      ...facts,
      homeworkAssignmentId: ASSIGNMENT,
      tutorSlug: "nova",
      ...({ masteryScore: 1, skillMastery: { "math.frac": 1 }, accommodations: ["x"], functioningLevel: "EMERGING", name: "Maya" } as any),
    })!;
    assert.deepEqual(Object.keys(p).sort(), [...HOMEWORK_LMS_PAYLOAD_KEYS].sort());
    assert.deepEqual(p.activity, { homeworkAssignmentId: ASSIGNMENT, tutorSlug: "nova" });
    assertCompletionOnly(p);

    const junk = buildHomeworkCompletedLmsPayload({ ...facts, homeworkAssignmentId: "worksheet 4 for Maya", tutorSlug: "Not A Slug!" })!;
    assert.deepEqual(junk.activity, {});
  });

  test("unattributable facts build nothing", () => {
    assert.equal(buildHomeworkCompletedLmsPayload({ ...facts, tenantId: null }), null);
    assert.equal(buildHomeworkCompletedLmsPayload({ ...facts, tenantId: "tenant-a" }), null);
    assert.equal(buildHomeworkCompletedLmsPayload({ ...facts, learnerId: "learner" }), null);
    assert.equal(buildHomeworkCompletedLmsPayload({ ...facts, sessionId: "" }), null);
    assert.equal(buildHomeworkCompletedLmsPayload({ ...facts, occurredAt: new Date("nope") }), null);
  });

  test("tutor SKU → canonical tutor slug", () => {
    assert.equal(tutorSlugForTutorSku("ADDON_TUTOR_MATH"), "nova");
    assert.equal(tutorSlugForTutorSku("ADDON_TUTOR_ELA"), "sage");
    assert.equal(tutorSlugForTutorSku("ADDON_TUTOR_CODING"), "pixel");
    assert.equal(tutorSlugForTutorSku(null), null);
    assert.equal(tutorSlugForTutorSku("ADDON_TUTOR_BOGUS"), null);
  });

  test("the forbidden-field scan matches the intake's on every contract key, at any depth", () => {
    for (const key of [
      "accommodations", "functioningLevel", "functioning_level", "iepGoals", "IEP", "section504", "plan504",
      "disability", "diagnoses", "sensoryProfile", "deliveryBand", "deliveryLevel", "gradeBand", "enrolledGrade",
      "gradeLevel", "name", "firstName", "lastName", "displayName", "email", "notes", "comment", "reason",
      "prompt", "answer", "transcript", "independentCorrect", "supportedSteps", "problemsCorrect", "stars", "xpEarned",
    ]) {
      const body = { activity: { nested: [{ [key]: 1 }] } };
      assert.equal(findForbiddenLmsField(body), `activity.nested[0].${key}`, key);
      assert.equal(intakeFindForbiddenField(body), `activity.nested[0].${key}`, `intake parity: ${key}`);
    }
  });

  test("the emitter enqueues once per session through onConflictDoNothing, and writes nothing for unattributable facts", async () => {
    const inserted: any[] = [];
    const targets: unknown[] = [];
    const tx = {
      insert: () => ({
        values: (v: any) => ({
          onConflictDoNothing: (cfg: any) => ({
            returning: async () => {
              targets.push(cfg?.target);
              if (inserted.some((i) => i.idempotencyKey === v.idempotencyKey)) return [];
              inserted.push(v);
              return [{ id: "r" }];
            },
          }),
        }),
      }),
      select: () => ({}),
      update: () => ({}),
    };
    const a = await emitHomeworkCompletedLmsEvent(tx as any, { ...facts, homeworkAssignmentId: ASSIGNMENT });
    const b = await emitHomeworkCompletedLmsEvent(tx as any, { ...facts, homeworkAssignmentId: ASSIGNMENT });
    assert.equal(a.enqueued, true);
    assert.equal(b.enqueued, false);
    assert.equal(inserted.length, 1);
    assert.equal(targets[0], adaptiveEventOutbox.idempotencyKey);
    const none = await emitHomeworkCompletedLmsEvent(tx as any, { ...facts, tenantId: undefined });
    assert.deepEqual(none, { enqueued: false, payload: null });
    assert.equal(inserted.length, 1);
  });
});

// ── the drain ───────────────────────────────────────────────────────────────

describe("IX04 tutor-svc outbox drain → integration-svc", () => {
  const payload = buildHomeworkCompletedLmsPayload({
    sessionId: HW_SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    homeworkAssignmentId: ASSIGNMENT,
    tutorSlug: "nova",
    occurredAt: new Date(),
  })!;
  const outboxRow = (overrides: Record<string, unknown> = {}) =>
    ({
      id: "o-1",
      tenantId: TENANT,
      learnerId: LEARNER,
      eventType: "homework.session.completed",
      payload,
      audience: "integration-svc",
      targetPath: "/internal/lms/events",
      correlationId: null,
      causationId: null,
      idempotencyKey: homeworkLmsIdempotencyKey(HW_SESSION),
      attempts: 0,
      ...overrides,
    }) as any;
  const noSleep = async () => undefined;

  function headersOf(init?: RequestInit): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, string>)) out[k.toLowerCase()] = String(v);
    return out;
  }

  test("delivers the bare payload to INTEGRATION_SVC_URL with service, audience, tenant and idempotency headers; the intake parser accepts it", async () => {
    process.env.INTEGRATION_SVC_URL = "http://integration.test:3068/";
    process.env.INTERNAL_SERVICE_TOKEN = "ix04-tutor-test-token";
    let seen: { url: string; method?: string; headers: Record<string, string>; body: any } | null = null;
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      seen = { url: String(url), method: init?.method, headers: headersOf(init), body };
      const parsed = parseLmsActivityEvent(body); // what the intake does first
      if (!parsed.ok) return new Response(JSON.stringify(parsed), { status: parsed.status });
      if (headersOf(init)["x-tenant-id"] !== parsed.event.tenantId) return new Response("{}", { status: 400 });
      return new Response(JSON.stringify({ matched: 0, recorded: 0 }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;

    assert.deepEqual(await deliverTutorOutboxRow(outboxRow(), { fetchImpl, sleep: noSleep }), { ok: true });
    assert.ok(seen);
    const s = seen as { url: string; method?: string; headers: Record<string, string>; body: any };
    assert.equal(s.url, "http://integration.test:3068/internal/lms/events");
    assert.equal(s.method, "POST");
    assert.equal(s.headers["x-service-token"], "ix04-tutor-test-token");
    assert.equal(s.headers["x-internal-service"], "tutor-svc");
    assert.equal(s.headers["x-aivo-audience"], "integration-svc");
    assert.equal(s.headers["x-tenant-id"], TENANT);
    assert.equal(s.headers["x-idempotency-key"], `lms:homework.session.completed:${HW_SESSION}`);
    assert.deepEqual(s.body, payload);
  });

  test("outside production the default base is http://localhost:3068; production without INTEGRATION_SVC_URL dead-letters without a call", async () => {
    delete process.env.INTEGRATION_SVC_URL;
    process.env.NODE_ENV = "development";
    assert.equal(integrationSvcBaseUrl(), "http://localhost:3068");
    let url = "";
    const ok = (async (u: string) => {
      url = String(u);
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow(), { fetchImpl: ok, sleep: noSleep }), { ok: true });
    assert.equal(url, "http://localhost:3068/internal/lms/events");

    process.env.NODE_ENV = "production";
    assert.equal(integrationSvcBaseUrl(), null);
    let called = false;
    const spy = (async () => {
      called = true;
      return new Response("{}");
    }) as unknown as typeof fetch;
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow(), { fetchImpl: spy, sleep: noSleep }), {
      ok: false,
      error: "unroutable_audience:integration-svc",
      retryable: false,
    });
    assert.equal(called, false);

    process.env.INTEGRATION_SVC_URL = "https://integration-svc.aivo.svc:3068";
    assert.equal(integrationSvcBaseUrl(), "https://integration-svc.aivo.svc:3068");
  });

  test("an unknown audience, a missing target path or a missing tenant dead-letters without a call", async () => {
    process.env.INTEGRATION_SVC_URL = "http://integration.test:3068";
    let called = false;
    const spy = (async () => {
      called = true;
      return new Response("{}");
    }) as unknown as typeof fetch;
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow({ audience: "brain-svc" }), { fetchImpl: spy }), {
      ok: false,
      error: "unroutable_audience:brain-svc",
      retryable: false,
    });
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow({ targetPath: null }), { fetchImpl: spy }), {
      ok: false,
      error: "missing_target_path",
      retryable: false,
    });
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow({ tenantId: null }), { fetchImpl: spy }), {
      ok: false,
      error: "missing_tenant",
      retryable: false,
    });
    assert.equal(called, false);
  });

  test("5xx, 429 and network failures retry; every other 4xx dead-letters", async () => {
    process.env.INTEGRATION_SVC_URL = "http://integration.test:3068";
    const withStatus = (status: number) =>
      (async () => new Response(JSON.stringify({ error: "x" }), { status })) as unknown as typeof fetch;
    for (const status of [500, 501, 502, 503, 504, 429]) {
      const r = await deliverTutorOutboxRow(outboxRow(), { fetchImpl: withStatus(status), sleep: noSleep });
      assert.deepEqual(r, { ok: false, error: `http_${status}`, retryable: true }, `status ${status}`);
    }
    for (const status of [400, 401, 403, 404, 409, 422]) {
      const r = await deliverTutorOutboxRow(outboxRow(), { fetchImpl: withStatus(status), sleep: noSleep });
      assert.deepEqual(r, { ok: false, error: `http_${status}`, retryable: false }, `status ${status}`);
    }
    const network = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    assert.deepEqual(await deliverTutorOutboxRow(outboxRow(), { fetchImpl: network, sleep: noSleep }), {
      ok: false,
      error: "fetch failed",
      retryable: true,
    });
    assert.equal(isRetryableDeliveryStatus(null), true);
    assert.equal(isRetryableDeliveryStatus(408), false);
  });

  test("drainTutorOutboxOnce requeues stale and claims ONLY tutor-svc rows (with a lease), then records delivered / failed / dead_letter", async () => {
    const dialect = new PgDialect();
    const render = (where: SQL | undefined) => (where ? dialect.sqlToQuery(where) : { sql: "", params: [] as unknown[] });
    const now = new Date("2026-10-26T12:00:00Z");
    const claimedRows = [
      { ...outboxRow({ id: "o-ok", idempotencyKey: "k-ok" }), sourceService: "tutor-svc", status: "pending", nextAttemptAt: now, maxAttempts: 8 },
      { ...outboxRow({ id: "o-503", idempotencyKey: "k-503" }), sourceService: "tutor-svc", status: "pending", nextAttemptAt: now, maxAttempts: 8 },
      { ...outboxRow({ id: "o-422", idempotencyKey: "k-422" }), sourceService: "tutor-svc", status: "pending", nextAttemptAt: now, maxAttempts: 8 },
    ];
    const updates: Array<{ phase: string; set: any; where: { sql: string; params: unknown[] } }> = [];
    let claimWhere: { sql: string; params: unknown[] } | null = null;
    const fakeDb: any = {
      update: () => ({
        set: (set: any) => ({
          where: (w: SQL) => {
            updates.push({ phase: "outcome", set, where: render(w) });
            const p = Promise.resolve(undefined);
            return { then: p.then.bind(p), catch: p.catch.bind(p), returning: async () => [] };
          },
        }),
      }),
      select: () => ({ from: () => ({ where: async () => [{ maxAttempts: 8 }] }) }),
      insert: () => ({}),
      transaction: async (fn: any) =>
        fn({
          select: () => ({
            from: (table: unknown) => {
              assert.equal(table, adaptiveEventOutbox);
              return {
                where: (w: SQL) => {
                  claimWhere = render(w);
                  return { orderBy: () => ({ limit: () => ({ for: async () => claimedRows }) }) };
                },
              };
            },
          }),
          update: () => ({
            set: (set: any) => ({
              where: async (w: SQL) => {
                updates.push({ phase: "claim", set, where: render(w) });
              },
            }),
          }),
        }),
    };
    const delivered: string[] = [];
    const stats = await drainTutorOutboxOnce(fakeDb, {
      now: () => now,
      deliver: async (row) => {
        delivered.push(row.id);
        if (row.id === "o-503") return { ok: false, error: "http_503", retryable: true };
        if (row.id === "o-422") return { ok: false, error: "http_422", retryable: false };
        return { ok: true };
      },
    });
    assert.deepEqual(stats, { claimed: 3, delivered: 1, retried: 1, deadLettered: 1 });
    assert.deepEqual(delivered, ["o-ok", "o-503", "o-422"]);

    // 1. requeue of abandoned deliveries — tutor-svc rows only.
    const requeue = updates[0]!;
    assert.equal(requeue.set.status, "pending");
    assert.ok(requeue.where.params.includes("tutor-svc") && requeue.where.params.includes("delivering"), JSON.stringify(requeue.where));
    // 2. the claim — tutor-svc rows only, pending/failed, due.
    assert.ok(claimWhere);
    const claim = claimWhere as { sql: string; params: unknown[] };
    assert.ok(claim.params.includes("tutor-svc"), JSON.stringify(claim));
    assert.ok(!claim.params.includes("homework-svc") && !claim.params.includes("learning-svc"));
    assert.match(claim.sql, /"source_service" = \$1/);
    // 3. the lease.
    const lease = updates.find((u) => u.phase === "claim")!;
    assert.equal(lease.set.status, "delivering");
    assert.equal((lease.set.nextAttemptAt as Date).getTime(), now.getTime() + TUTOR_OUTBOX_CLAIM_LEASE_MS);
    // 4. outcomes.
    const outcomes = updates.filter((u) => u.phase === "outcome" && u.set.status !== "pending").map((u) => u.set.status);
    assert.deepEqual(outcomes, ["delivered", "failed", "dead_letter"]);
  });

  test("the periodic drain is off under NODE_ENV=test and on otherwise", () => {
    assert.equal(tutorOutboxDrainEnabled({ NODE_ENV: "test" }), false);
    assert.equal(tutorOutboxDrainEnabled({ NODE_ENV: "production" }), true);
    assert.equal(tutorOutboxDrainEnabled({}), true);
  });
});
