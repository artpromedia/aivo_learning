/**
 * IX04 — homework-svc producer of the completion-only LMS activity event.
 *
 *   - completing a session (POST /:id/complete, or stepping into `complete`)
 *     enqueues ONE `homework.session.completed` outbox row (audience
 *     integration-svc, /internal/lms/events, key
 *     lms:homework.session.completed:<sessionId>) in the SAME transaction as
 *     the session's completion write; an outbox failure commits neither and
 *     the retry still lands it; a replay adds nothing;
 *   - the payload carries NO masteryScore / skillMastery / masteryBasis / any
 *     correct count — even though the session recorded correct answers — and
 *     none of the profile's functioning level, accommodations or sensory
 *     data, the problems' text, or the topic;
 *   - a session completed with no work (start → /complete, no answer, the
 *     step flow not walked) completes in AIVO but enqueues NO LMS row;
 *   - the homework drain routes integration-svc rows with tenant + service
 *     headers, retries any 5xx / 408 / 429 / network failure, dead-letters
 *     other 4xx, and fails closed in production without INTEGRATION_SVC_URL.
 *
 * Hermetic: a fake drizzle handle with real transaction staging semantics.
 */
import { afterEach, describe, expect, it } from "vitest";
import { adaptiveEventOutbox, homeworkSessions, learners } from "@aivo/db";
import { buildApp } from "../../server.js";
import { clearHomeworkSessionsForTest, setProblemsForTest } from "../homework-sessions.js";
import { defaultHomeworkEventPublisher } from "../../lib/homework-events.js";
import {
  LMS_ACTIVITY_KEYS,
  LMS_PAYLOAD_KEYS,
  buildLmsActivityEventPayload,
  emitHomeworkCompletedLmsEvent,
  findForbiddenLmsField,
} from "../../lib/lms-activity-event.js";
import { deliverHomeworkOutboxRow, drainHomeworkOutboxOnce } from "../../lib/outbox-drain.js";
import { homeworkSessionShowsWork } from "../../lib/session-store.js";
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../../lib/homework-helper.js";

const learnerId = "11111111-1111-4111-8111-111111111111";
const parentId = "33333333-3333-4333-8333-333333333333";
const tenantId = "00000000-0000-4000-8000-000000000001";
const assignmentId = "55555555-5555-4555-8555-555555555555";
const lmsAssignmentId = "44444444-4444-4444-8444-444444444444";

const PROFILE = {
  functioningLevel: "EMERGING",
  accommodations: ["extended_time", "read_aloud"],
  sensoryProfile: { noise: "low" },
  preferredSurfaces: ["tap"],
};

interface Write {
  kind: "insert" | "update";
  table: unknown;
  values: any;
}

/** Fake drizzle handle: tx writes stage and reach `committed` only on resolve. */
function makeDb(opts: { failOutboxInserts?: number } = {}) {
  const committed: Write[] = [];
  let failuresLeft = opts.failOutboxInserts ?? 0;
  let sessionSeq = 0;
  const outboxKeys = new Set<string>();
  const learnerRow = [{ id: learnerId, userId: "u", parentId, tenantId }];
  const handle = (sink: Write[]) => ({
    select() {
      return {
        from(table: unknown) {
          const rows = table === learners ? learnerRow : [];
          return { where() { return Object.assign(Promise.resolve(rows), { limit: async () => rows }); } };
        },
      };
    },
    update(table: unknown) {
      return {
        set(values: any) {
          sink.push({ kind: "update", table, values });
          return { where() { return { returning: async () => [{ id: "row" }], then: (r: any) => r(undefined) }; } };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(values: any) {
          if (table === adaptiveEventOutbox && failuresLeft > 0) {
            failuresLeft -= 1;
            throw new Error("synthetic outbox failure");
          }
          const returning = async () => {
            if (table === adaptiveEventOutbox) {
              if (outboxKeys.has(values.idempotencyKey)) return [];
              outboxKeys.add(values.idempotencyKey);
            }
            sink.push({ kind: "insert", table, values });
            if (table === homeworkSessions) return [{ id: `66666666-6666-4666-8666-00000000000${++sessionSeq}` }];
            return [{ id: table === adaptiveEventOutbox ? "outbox-row" : assignmentId }];
          };
          return { returning, onConflictDoNothing: () => ({ returning }) };
        },
      };
    },
  });
  const db: any = handle(committed);
  db.transaction = async (fn: (tx: unknown) => Promise<unknown>) => {
    const staged: Write[] = [];
    const result = await fn(handle(staged)); // throw → staged discarded
    committed.push(...staged);
    return result;
  };
  return { db, committed };
}

async function appFor(db: any) {
  const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db });
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = {
      actorId: parentId,
      actorRole: "parent",
      tenant: { tenantId, role: "parent" },
      sourceService: "test",
    };
  });
  await app.ready();
  return app;
}

const lmsWrites = (writes: Write[]) => writes.filter((w) => w.kind === "insert" && w.table === adaptiveEventOutbox);
const completionUpdates = (writes: Write[]) =>
  writes.filter((w) => w.kind === "update" && w.table === homeworkSessions && w.values?.endedAt instanceof Date);

function allKeys(value: unknown, out: string[] = []): string[] {
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out.push(k);
    allKeys(v, out);
  }
  return out;
}

function expectCompletionOnly(payload: any) {
  expect(findForbiddenLmsField(payload)).toBeNull();
  const keys = allKeys(payload);
  for (const k of [
    "masteryScore", "skillMastery", "masteryBasis", "masteryUpdates", "completionQuality",
    "problemsCorrect", "problemsAttempted", "correct", "xpEarned",
    "functioningLevel", "accommodations", "sensoryProfile", "profile", "adaptation",
    "problems", "prompt", "topic", "subject", "sourceContext", "description",
  ]) {
    expect(keys, `${k} must not reach an LMS`).not.toContain(k);
  }
  for (const k of Object.keys(payload)) expect(LMS_PAYLOAD_KEYS as readonly string[]).toContain(k);
  for (const k of Object.keys(payload.activity ?? {})) expect(LMS_ACTIVITY_KEYS as readonly string[]).toContain(k);
}

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
afterEach(() => {
  clearHomeworkSessionsForTest();
  defaultHomeworkEventPublisher.clear();
  globalThis.fetch = originalFetch;
  for (const k of ["INTEGRATION_SVC_URL", "NODE_ENV", "INTERNAL_SERVICE_TOKEN"]) {
    if (originalEnv[k] === undefined) delete process.env[k];
    else process.env[k] = originalEnv[k];
  }
});

async function startAndAnswer(app: any) {
  const start = await app.inject({
    method: "POST",
    url: "/api/homework-sessions",
    payload: { learnerId, subject: "math", topic: "Fractions worksheet for Maya", profile: PROFILE, tutorSlug: "nova", lmsAssignmentId },
  });
  expect(start.statusCode).toBe(201);
  const sessionId = start.json().id as string;
  setProblemsForTest(sessionId, [
    { id: "p1", prompt: "What is 1/2 + 1/4?", expectedAnswer: "3/4", skill: "math.frac" },
    { id: "p2", prompt: "What is 1/3 + 1/3?", expectedAnswer: "2/3", skill: "math.frac" },
    { id: "p3", prompt: "What is 1/4 + 1/4?", expectedAnswer: "1/2", skill: "math.frac" },
  ]);
  for (const [problemId, response] of [["p1", "3/4"], ["p2", "2/3"], ["p3", "1/8"]] as const) {
    const r = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId, response },
    });
    expect(r.statusCode).toBe(200);
  }
  return sessionId;
}

describe("IX04 homework.session.completed (completion only)", () => {
  it("complete commits ONE completion-only LMS row in the same transaction; a replay adds nothing", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    const sessionId = await startAndAnswer(app);
    expect(lmsWrites(committed)).toHaveLength(0);

    const res = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(res.statusCode).toBe(200);
    const rows = lmsWrites(committed);
    expect(rows).toHaveLength(1);
    const row = rows[0]!.values;
    expect(row.audience).toBe("integration-svc");
    expect(row.targetPath).toBe("/internal/lms/events");
    expect(row.eventType).toBe("homework.session.completed");
    expect(row.sourceService).toBe("homework-svc");
    expect(row.aggregateType).toBe("homework_session");
    expect(row.idempotencyKey).toBe(`lms:homework.session.completed:${sessionId}`);
    expect(row.tenantId).toBe(tenantId);
    expect(row.learnerId).toBe(learnerId);
    expect(Object.keys(row.payload).sort()).toEqual(
      ["activity", "completion", "eventType", "learnerId", "occurredAt", "schema", "sourceEventId", "tenantId"],
    );
    expect(row.payload.activity).toEqual({ tutorSlug: "nova", homeworkAssignmentId: assignmentId, lmsAssignmentId });
    expect(row.payload.completion).toBe("completed");
    expectCompletionOnly(row.payload);
    // The in-process mastery publish is unchanged (AIVO-internal).
    expect(defaultHomeworkEventPublisher.last?.problemsCorrect).toBe(2);

    const again = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(again.statusCode).toBe(200);
    expect(lmsWrites(committed)).toHaveLength(1);
    await app.close();
  });

  it("an outbox failure rolls back the completion write; the retry lands both exactly once", async () => {
    const { db, committed } = makeDb({ failOutboxInserts: 1 });
    const app = await appFor(db);
    const sessionId = await startAndAnswer(app);

    const crash = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(crash.statusCode).toBe(500);
    expect(lmsWrites(committed)).toHaveLength(0);
    expect(completionUpdates(committed)).toHaveLength(0);

    const retry = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(retry.statusCode).toBe(200);
    expect(lmsWrites(committed)).toHaveLength(1);
    expect(completionUpdates(committed)).toHaveLength(1);
    await app.close();
  });

  it("stepping into `complete` also enqueues the event once; a later /complete adds nothing", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    const sessionId = await startAndAnswer(app);
    for (let i = 0; i < 6; i++) {
      const r = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/step` });
      expect(r.statusCode).toBe(200);
    }
    expect(lmsWrites(committed)).toHaveLength(1);
    await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(lmsWrites(committed)).toHaveLength(1);
    expectCompletionOnly(lmsWrites(committed)[0]!.values.payload);
    await app.close();
  });

  it("start → /complete with no work completes the session but enqueues NO LMS row (also after one step)", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    for (const steps of [0, 1, 3]) {
      const start = await app.inject({
        method: "POST",
        url: "/api/homework-sessions",
        payload: { learnerId, subject: "math", topic: "t", tutorSlug: "nova", lmsAssignmentId },
      });
      expect(start.statusCode).toBe(201);
      const sessionId = start.json().id as string;
      for (let i = 0; i < steps; i++) {
        expect((await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/step` })).statusCode).toBe(200);
      }
      const before = completionUpdates(committed).length;
      const res = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
      expect(res.statusCode).toBe(200);
      expect(res.json().stepState.currentStep).toBe("complete");
      expect(completionUpdates(committed).length, `steps=${steps}: the session still completes`).toBe(before + 1);
    }
    expect(lmsWrites(committed), "no work → nothing posts to an LMS").toHaveLength(0);
    await app.close();
  });

  it("walking every working step (no answers) counts as work: stepping into `complete` enqueues once", async () => {
    const { db, committed } = makeDb();
    const app = await appFor(db);
    const start = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math", topic: "t", tutorSlug: "nova" },
    });
    const sessionId = start.json().id as string;
    for (let i = 0; i < 4; i++) {
      expect((await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/step` })).statusCode).toBe(200);
    }
    expect(lmsWrites(committed)).toHaveLength(1);
    expectCompletionOnly(lmsWrites(committed)[0]!.values.payload);
    await app.close();
  });

  it("homeworkSessionShowsWork: an answered problem, or all four working steps walked", () => {
    const st = (history: any[], currentStep: any = "complete") => ({ currentStep, history });
    expect(homeworkSessionShowsWork({ stepState: st([]), problems: [] })).toBe(false);
    expect(homeworkSessionShowsWork({ stepState: st(["understand", "plan", "solve"]), problems: [{ id: "p", prompt: "", attempted: false }] })).toBe(false);
    expect(homeworkSessionShowsWork({ stepState: st([]), problems: [{ id: "p", prompt: "", attempted: true }] })).toBe(true);
    expect(homeworkSessionShowsWork({ stepState: st(["understand", "plan", "solve", "check"]), problems: [] })).toBe(true);
  });

  it("the builder and emitter never carry a score for homework, whatever they are given", async () => {
    const p = buildLmsActivityEventPayload({
      ...(PROFILE as any),
      eventType: "homework.session.completed",
      sourceEventId: "sess-1",
      tenantId,
      learnerId,
      occurredAt: new Date(),
      activity: { tutorSlug: "nova", ...(PROFILE as any) },
      masteryScore: 1,
      skillMastery: { "math.frac": 1 },
      masteryBasis: "bkt_p_mastery",
    } as any)!;
    expect(p.activity).toEqual({ tutorSlug: "nova" });
    expectCompletionOnly(p);

    const inserted: any[] = [];
    const tx = {
      insert: () => ({ values: (v: any) => ({ onConflictDoNothing: () => ({ returning: async () => { inserted.push(v); return [{ id: "r" }]; } }) }) }),
      select: () => ({}),
      update: () => ({}),
    };
    await emitHomeworkCompletedLmsEvent(tx as any, { sessionId: "sess-2", tenantId, learnerId, tutorSlug: "Not A Slug!", homeworkAssignmentId: null });
    expect(inserted[0].payload.activity).toEqual({});
    expectCompletionOnly(inserted[0].payload);
  });
});

describe("IX04 homework outbox drain", () => {
  const row = (payload: unknown) =>
    ({
      id: "o-1", tenantId, learnerId, eventType: "homework.session.completed", payload,
      audience: "integration-svc", targetPath: "/internal/lms/events", correlationId: null, causationId: null,
      idempotencyKey: "lms:homework.session.completed:sess-1", attempts: 0,
    }) as any;

  it("delivers the bare payload with tenant + service headers; 503 retries; 422 dead-letters; unknown audience and prod-without-URL fail closed", async () => {
    process.env.INTEGRATION_SVC_URL = "http://integration.test:3068/";
    process.env.INTERNAL_SERVICE_TOKEN = "ix04-test-token";
    const payload = buildLmsActivityEventPayload({ eventType: "homework.session.completed", sourceEventId: "sess-1", tenantId, learnerId, occurredAt: new Date() });
    let seen: any = null;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen = { url: String(url), headers: init.headers, body: JSON.parse(String(init.body)) };
      return new Response(JSON.stringify({ matched: 0, recorded: 0 }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    expect(await deliverHomeworkOutboxRow(row(payload))).toEqual({ ok: true });
    expect(seen.url).toBe("http://integration.test:3068/internal/lms/events");
    expect(seen.headers["x-tenant-id"]).toBe(tenantId);
    expect(seen.headers["x-aivo-audience"]).toBe("integration-svc");
    expect(seen.headers["x-idempotency-key"]).toBe("lms:homework.session.completed:sess-1");
    expect(seen.headers["x-service-token"]).toBeTruthy();
    expect(seen.body).toEqual(payload);

    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch;
    expect(await deliverHomeworkOutboxRow(row(payload))).toMatchObject({ ok: false, retryable: true });
    globalThis.fetch = (async () => new Response("{}", { status: 422 })) as unknown as typeof fetch;
    expect(await deliverHomeworkOutboxRow(row(payload))).toMatchObject({ ok: false, retryable: false });
    // Any intake 5xx (the shared client alone dead-letters 500/501/505), 408,
    // 429 and network failures retry; other 4xx dead-letter.
    for (const status of [500, 501, 505, 408, 429]) {
      globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
      expect(await deliverHomeworkOutboxRow(row(payload)), `status ${status}`).toMatchObject({ ok: false, retryable: true });
    }
    for (const status of [400, 401, 404]) {
      globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
      expect(await deliverHomeworkOutboxRow(row(payload)), `status ${status}`).toMatchObject({ ok: false, retryable: false });
    }
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect(await deliverHomeworkOutboxRow(row(payload))).toMatchObject({ ok: false, retryable: true });
    expect(await deliverHomeworkOutboxRow({ ...row(payload), audience: "brain-svc" })).toEqual({
      ok: false, error: "unroutable_audience:brain-svc", retryable: false,
    });

    delete process.env.INTEGRATION_SVC_URL;
    process.env.NODE_ENV = "production";
    let called = false;
    globalThis.fetch = (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch;
    expect(await deliverHomeworkOutboxRow(row(payload))).toEqual({
      ok: false, error: "unroutable_audience:integration-svc", retryable: false,
    });
    expect(called).toBe(false);
  });

  it("drainHomeworkOutboxOnce claims homework-svc rows only, with a claim lease, after requeueing stale deliveries", async () => {
    const calls: string[] = [];
    const fakeDb: any = {
      update: () => ({ set: (v: any) => { calls.push(`update:${v.status}`); return { where: () => ({ returning: async () => [] }) }; } }),
      transaction: async (fn: any) =>
        fn({
          select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: () => ({ for: async () => { calls.push("claim"); return []; } }) }) }) }) }),
          update: () => ({ set: () => ({ where: async () => undefined }) }),
        }),
      select: () => ({}),
      insert: () => ({}),
    };
    const stats = await drainHomeworkOutboxOnce(fakeDb);
    expect(stats.claimed).toBe(0);
    expect(calls).toEqual(["update:pending", "claim"]);
  });
});
