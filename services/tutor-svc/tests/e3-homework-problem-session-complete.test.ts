/**
 * E3(b) — the homework problem session is completed at the REAL end of the
 * homework session, by the service that owns that end (tutor-svc's
 * POST /api/tutors/homework/session/:sessionId/complete), so the
 * problem-session ledger's completion hook (scratchpad / frustration /
 * eraser signals → recommendation-svc) can run.
 *
 * Before: nothing ever called /api/problem-sessions/:id/complete, and
 * tutor-svc's ledger create call carried NO credentials, so
 * problem-session-svc's enterprise auth hook 401'd it — no homework problem
 * session ever existed to complete.
 *
 * Hermetic but real on both ends: tutor-svc's real homework route on a bare
 * Fastify app with a fake drizzle handle, and problem-session-svc's REAL
 * app (buildApp with its enterprise auth hook ON — imported by relative
 * path) behind a fetch bridge. So the test proves problem-session-svc
 * accepts EXACTLY the headers tutor-svc sends.
 */
import { test, describe, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { homeworkAssignments, homeworkSessions, learners } from "@aivo/db";
// The receiving service's own app and store.
import { buildApp as buildProblemSessionApp } from "../../problem-session-svc/src/server.js";
import { InMemoryProblemSessionStore } from "../../problem-session-svc/src/services/problem-session-store.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";
const PS_URL = "http://problem-session.test";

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

/** tutor-svc side: the rows the completion route reads; writes accepted. */
function tutorDb() {
  const session = {
    id: HW_SESSION,
    homeworkAssignmentId: ASSIGNMENT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    messages: [],
    startedAt: new Date(Date.now() - 600_000),
    endedAt: null,
  };
  const assignment = { id: ASSIGNMENT, learnerId: LEARNER, subject: "math", detectedSubject: "MATH", extractedProblems: [] };
  const learner = { id: LEARNER, tenantId: TENANT, parentId: PARENT, userId: LEARNER };
  const rowsFor = (table: unknown): unknown[] =>
    table === homeworkSessions ? [session] : table === homeworkAssignments ? [assignment] : table === learners ? [learner] : [];
  const handle: any = {
    select: () => ({ from: (table: unknown) => chain(rowsFor(table)) }),
    update: () => ({
      set: () => {
        const p = Promise.resolve(undefined);
        return { where: () => ({ then: p.then.bind(p), catch: p.catch.bind(p), returning: async () => [] }) };
      },
    }),
    insert: () => ({
      values: (values: any) => {
        const exec = async () => [{ id: "row-1", ...values }];
        return {
          onConflictDoNothing: () => ({ returning: exec }),
          returning: exec,
          then: (res: any, rej: any) => exec().then(res, rej),
        };
      },
    }),
    execute: withUnmanagedDiscovery(async () => ({ rows: [] })),
  };
  handle.transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(handle);
  return handle;
}

/** problem-session-svc side: learner lookup for its scope check. */
function problemSessionDb() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: LEARNER, userId: LEARNER, parentId: PARENT, tenantId: TENANT }],
        }),
      }),
    }),
  } as any;
}

let security: typeof import("@aivo/security");
let learnerToken: string;
const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let psApp: FastifyInstance;
let psStore: InMemoryProblemSessionStore;
let sent: Array<{ method: string; url: string; headers: Record<string, string> }>;

before(async () => {
  security = await import("@aivo/security");
  await security.initKeys();
  learnerToken = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
});

async function bridgeToProblemSessionSvc(opts: { failComplete?: boolean } = {}) {
  psStore = new InMemoryProblemSessionStore();
  // Auth hook ON (no skipAuth): the real enterprise service-identity check.
  psApp = await buildProblemSessionApp({ store: psStore, db: problemSessionDb(), skipJobs: true });
  await psApp.ready();
  sent = [];
  globalThis.fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (!url.startsWith(PS_URL)) return new Response("{}", { status: 404 });
    const headers = Object.fromEntries(new Headers(init.headers as HeadersInit).entries());
    const method = (init.method ?? "GET").toUpperCase();
    sent.push({ method, url, headers });
    if (opts.failComplete && url.endsWith("/complete")) {
      return new Response('{"error":"boom"}', { status: 500 });
    }
    const res = await psApp.inject({
      method: method as any,
      url: url.slice(PS_URL.length),
      headers,
      payload: init.body ? String(init.body) : undefined,
    });
    return new Response(res.body, { status: res.statusCode, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "1";
  process.env.PROBLEM_SESSION_SVC_URL = PS_URL;
}

afterEach(async () => {
  globalThis.fetch = realFetch;
  for (const k of ["AIVO_FEATURE_PROBLEM_SESSION_LEDGER", "PROBLEM_SESSION_SVC_URL"]) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  await psApp?.close();
});

after(() => {
  globalThis.fetch = realFetch;
});

async function tutorApp(): Promise<FastifyInstance> {
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  const app = Fastify();
  registerHomeworkRoutes(app, tutorDb());
  await app.ready();
  return app;
}

function completeHomework(app: FastifyInstance) {
  return app.inject({
    method: "POST",
    url: `/api/tutors/homework/session/${HW_SESSION}/complete`,
    headers: { authorization: `Bearer ${learnerToken}` },
    payload: { problemsAttempted: 2, problemsCompleted: 1 },
  });
}

function assertServiceHeaders(h: Record<string, string>) {
  assert.ok(h["x-service-token"], "x-service-token present");
  assert.equal(h["x-internal-service"], "tutor-svc");
  assert.equal(h["x-aivo-audience"], "problem-session-svc");
  assert.equal(h["x-tenant-id"], TENANT);
}

describe("E3(b) homework end completes the homework problem session", () => {
  test("the ledger CREATE is service-authenticated and accepted by problem-session-svc", async () => {
    await bridgeToProblemSessionSvc();
    const { recordHomeworkProblemSession } = await import("../src/lib/problem-session-ledger.js");
    const created = await recordHomeworkProblemSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: HW_SESSION,
      subject: "math",
      tutorSku: "ADDON_TUTOR_MATH",
    });
    assert.equal(sent.length, 1);
    assertServiceHeaders(sent[0].headers);
    assert.ok(created?.id, "problem-session-svc accepted the create (201)");
    const stored = await psStore.getSession(created!.id);
    assert.equal(stored?.sourceSessionId, HW_SESSION);
    assert.equal(stored?.source, "homework");
    assert.equal(stored?.status, "active");
  });

  test("completing the homework session completes ITS problem session with the caller's real service headers", async () => {
    await bridgeToProblemSessionSvc();
    // An unrelated active session for the same learner must NOT be completed.
    const other = await psStore.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "lesson",
      sourceSessionId: "some-lesson-session",
    });
    const mine = await psStore.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "homework",
      sourceSessionId: HW_SESSION,
    });
    const app = await tutorApp();
    const res = await completeHomework(app);
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().status, "completed");

    const completeCalls = sent.filter((s) => s.method === "POST" && s.url.endsWith("/complete"));
    assert.equal(completeCalls.length, 1);
    assert.ok(completeCalls[0].url.includes(mine.id));
    for (const call of sent) assertServiceHeaders(call.headers);
    assert.equal((await psStore.getSession(mine.id))?.status, "completed");
    assert.equal((await psStore.getSession(other.id))?.status, "active");

    // Idempotent: a replayed homework completion leaves it completed and
    // does not touch the unrelated session.
    const firstCompletedAt = (await psStore.getSession(mine.id))?.completedAt;
    const replay = await completeHomework(app);
    assert.equal(replay.statusCode, 200);
    assert.equal((await psStore.getSession(mine.id))?.status, "completed");
    assert.equal((await psStore.getSession(mine.id))?.completedAt, firstCompletedAt);
    assert.equal((await psStore.getSession(other.id))?.status, "active");
    await app.close();
  });

  test("a ledger failure never fails the homework completion", async () => {
    await bridgeToProblemSessionSvc({ failComplete: true });
    await psStore.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "homework",
      sourceSessionId: HW_SESSION,
    });
    const app = await tutorApp();
    const res = await completeHomework(app);
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().status, "completed");
    await app.close();
  });

  test("flag off: no ledger traffic at all", async () => {
    await bridgeToProblemSessionSvc();
    delete process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER;
    const app = await tutorApp();
    const res = await completeHomework(app);
    assert.equal(res.statusCode, 200);
    assert.equal(sent.length, 0);
    await app.close();
  });

  test("BH06 / HW19: resolves and completes exact logical homework session even after >50 intervening sessions and deduplicates repeated create", async () => {
    await bridgeToProblemSessionSvc();
    const { recordHomeworkProblemSession } = await import("../src/lib/problem-session-ledger.js");
    const first = await recordHomeworkProblemSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: HW_SESSION,
      subject: "math",
      tutorSku: "ADDON_TUTOR_MATH",
    });
    const duplicate = await recordHomeworkProblemSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: HW_SESSION,
      subject: "math",
      tutorSku: "ADDON_TUTOR_MATH",
    });
    assert.ok(first?.id);
    assert.equal(duplicate?.id, first!.id, "duplicate ledger create returns the existing session id");

    // Insert 65 newer active sessions so a naive recent-50 scan would drop `first`.
    const interveningIds: string[] = [];
    for (let i = 0; i < 65; i++) {
      const s = await psStore.createSession({
        tenantId: TENANT,
        learnerId: LEARNER,
        subject: "math",
        source: "lesson",
        sourceSessionId: `intervening-${i}`,
      });
      interveningIds.push(s.id);
    }

    const app = await tutorApp();
    const res = await completeHomework(app);
    assert.equal(res.statusCode, 200);
    assert.equal((await psStore.getSession(first!.id))?.status, "completed");
    for (const id of interveningIds) {
      assert.equal((await psStore.getSession(id))?.status, "active");
    }
    await app.close();
  });
});
