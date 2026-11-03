/**
 * assessment-svc → problem-session-svc baseline ledger record is
 * SERVICE-authenticated.
 *
 * problem-session-svc runs the enterprise auth hook, which accepts an
 * internal caller only with the canonical envelope (x-service-token,
 * x-internal-service, x-aivo-audience: problem-session-svc, x-tenant-id).
 *
 * Before: the baseline create (discovery completion → POST
 * /api/problem-sessions) sent a bare content-type with NO credentials, so
 * problem-session-svc 401'd it and no baseline problem session was ever
 * recorded.
 *
 * Hermetic but real on both ends: assessment-svc's real discovery-complete
 * route on a bare Fastify app with a table-aware fake drizzle handle (the
 * discovery-curriculum-provenance harness), and problem-session-svc's REAL
 * app (buildApp with its enterprise auth hook ON, imported by relative path)
 * behind a fetch bridge. So the test proves problem-session-svc accepts
 * EXACTLY the headers assessment-svc sends.
 */
import { test, describe, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { signJWT } from "@aivo/security";
import {
  learners,
  parentAssessments,
  baselineRequirementSets,
  baselineRequirements,
} from "@aivo/db";
// The receiving service's own app and store.
import { buildApp as buildProblemSessionApp } from "../../problem-session-svc/src/server.js";
import { InMemoryProblemSessionStore } from "../../problem-session-svc/src/services/problem-session-store.js";

// The ledger record sits on the legacy client-counted Discovery completion,
// which answers 410 unless the migration-window flag is on.
process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";

const PS_URL = "http://problem-session.test";
// Set before the route module is (dynamically) imported, so the base URL is
// the bridge's whether the module reads it at load or per call.
process.env.PROBLEM_SESSION_SVC_URL = PS_URL;
const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";
const ATTEMPT_ID = "55555555-5555-4555-8555-555555555555";

const LEARNER_ROW = {
  id: LEARNER,
  userId: USER,
  parentId: PARENT,
  tenantId: TENANT,
  functioningLevel: "STANDARD",
  gradeLevel: "3",
  curriculumAlignment: {},
  zipCode: "94110",
};

/** assessment-svc side: thenable chains resolving the rows the route reads. */
function assessmentDb() {
  const rowsFor = (table: unknown): Array<Record<string, unknown>> => {
    if (table === learners) return [LEARNER_ROW];
    if (table === parentAssessments) {
      return [
        {
          id: "99999999-9999-4999-8999-999999999999",
          submittedBy: PARENT,
          submitterRelationship: "parent",
          verifiedEducationDecisionAuthority: true,
          communicationMode: "verbal",
          deviceInteraction: "independent",
          responseMethod: "touch_select",
          completedAt: new Date(),
          responses: {},
        },
      ];
    }
    if (table === baselineRequirementSets) {
      return [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          tenantId: TENANT,
          learnerId: LEARNER,
          version: 1,
          status: "active",
          source: "system",
          startGate: "strict",
          finalizeGate: "strict",
          allowParentWaiver: true,
          policyHash: "md5:test-policy",
        },
      ];
    }
    if (table === baselineRequirements) {
      return [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          requirementSetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          learnerId: LEARNER,
          evidenceType: "parent_assessment",
          relationshipRole: "parent",
          relationshipId: null,
          assessorUserId: PARENT,
          requirementScope: "member_specific",
          discipline: null,
          subject: null,
          required: true,
          dueAt: null,
          source: "system",
          waiverAllowed: false,
          waivedAt: null,
          reinstatedAt: null,
          createdAt: new Date(),
        },
      ];
    }
    return [];
  };
  const chain = (rows: Array<Record<string, unknown>>) => {
    const c: Record<string, unknown> = {};
    c.where = () => c;
    c.orderBy = () => c;
    c.limit = () => c;
    c.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
      Promise.resolve(rows).then(resolve, reject);
    return c;
  };
  return {
    select: () => ({ from: (table: unknown) => chain(rowsFor(table)) }),
    insert: () => ({
      values: (v: unknown) => {
        const c: Record<string, unknown> = {};
        c.returning = async () => [{ id: ATTEMPT_ID, ...(Array.isArray(v) ? {} : (v as object)) }];
        c.onConflictDoUpdate = () => c;
        c.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
          Promise.resolve([]).then(resolve, reject);
        return c;
      },
    }),
    update: () => ({ set: () => ({ where: () => Promise.resolve([]) }) }),
  };
}

/** problem-session-svc side: learner lookup for its scope check. */
function problemSessionDb() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: LEARNER, userId: USER, parentId: PARENT, tenantId: TENANT }],
        }),
      }),
    }),
  } as any;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let psApp: FastifyInstance | undefined;
let psStore: InMemoryProblemSessionStore;
let sent: Array<{ method: string; url: string; headers: Record<string, string>; status?: number }>;
let inflight: Promise<unknown>[];

async function bridgeToProblemSessionSvc(opts: { failAll?: boolean } = {}) {
  psStore = new InMemoryProblemSessionStore();
  // Auth hook ON (no skipAuth): the real enterprise service-identity check.
  psApp = await buildProblemSessionApp({ store: psStore, db: problemSessionDb(), skipJobs: true });
  await psApp.ready();
  sent = [];
  inflight = [];
  globalThis.fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (url.includes("/api/brain/clone")) {
      return jsonResponse({ approval_status: "PENDING", brain_state_id: "bs-1" });
    }
    if (!url.startsWith(PS_URL)) return jsonResponse({});
    const headers = Object.fromEntries(new Headers(init.headers as HeadersInit).entries());
    const method = (init.method ?? "GET").toUpperCase();
    const record: (typeof sent)[number] = { method, url, headers };
    sent.push(record);
    if (opts.failAll) throw new Error("ECONNREFUSED");
    const pending = psApp!.inject({
      method: method as any,
      url: url.slice(PS_URL.length),
      headers,
      payload: init.body ? String(init.body) : undefined,
    });
    inflight.push(pending);
    const res = await pending;
    record.status = res.statusCode;
    return new Response(res.body, {
      status: res.statusCode,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
  process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "1";
  process.env.PROBLEM_SESSION_SVC_URL = PS_URL;
}

/** Wait for the fire-and-forget ledger call to land in problem-session-svc. */
async function settleLedger(): Promise<void> {
  for (let i = 0; i < 50; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    const pending = inflight.splice(0);
    if (pending.length > 0) await Promise.allSettled(pending);
    else if (sent.length > 0) return;
  }
}

afterEach(async () => {
  globalThis.fetch = realFetch;
  for (const k of ["AIVO_FEATURE_PROBLEM_SESSION_LEDGER", "PROBLEM_SESSION_SVC_URL"]) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  await psApp?.close();
  psApp = undefined;
});

after(() => {
  globalThis.fetch = realFetch;
});

async function assessmentApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  (app as unknown as { db: unknown }).db = assessmentDb();
  const { registerLearnerBaselineRoutes } = await import("../src/routes/learner-baseline.js");
  await registerLearnerBaselineRoutes(app);
  await app.ready();
  return app;
}

async function completeDiscovery(app: FastifyInstance) {
  const token = await signJWT({ sub: USER, role: "LEARNER", tenantId: TENANT });
  return app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${token}` },
    payload: {
      chapterResults: [
        { chapterId: "nova_number_galaxy", domain: "math", correct: 4, total: 5, difficulty: "medium", avgLatencyMs: 950 },
      ],
      totalCorrect: 4,
      totalAttempts: 5,
      xpEarned: 40,
      responseLatencies: [900, 1100],
    },
  });
}

function assertServiceHeaders(h: Record<string, string>) {
  assert.ok(h["x-service-token"], "x-service-token present");
  assert.equal(h["x-internal-service"], "assessment-svc");
  assert.equal(h["x-aivo-audience"], "problem-session-svc");
  assert.equal(h["x-tenant-id"], TENANT);
}

describe("assessment-svc baseline problem-session record carries the internal-service envelope", () => {
  test("baseline create is service-authenticated and accepted by problem-session-svc", async () => {
    await bridgeToProblemSessionSvc();
    const app = await assessmentApp();
    try {
      const res = await completeDiscovery(app);
      assert.equal(res.statusCode, 200, res.body);
      await settleLedger();
    } finally {
      await app.close();
    }
    const creates = sent.filter((s) => s.method === "POST" && s.url === `${PS_URL}/api/problem-sessions`);
    assert.equal(creates.length, 1, "one ledger create");
    assertServiceHeaders(creates[0].headers);
    assert.equal(creates[0].status, 201, "problem-session-svc accepted the create");

    const stored = await psStore.listRecentForLearner(LEARNER, 10);
    assert.equal(stored.length, 1, "the baseline problem session was recorded");
    assert.equal(stored[0].source, "baseline");
    assert.equal(stored[0].sourceSessionId, ATTEMPT_ID);
    assert.equal(stored[0].subject, "math");
    assert.equal(stored[0].tenantId, TENANT);
  });

  test("a ledger outage never fails the baseline completion", async () => {
    await bridgeToProblemSessionSvc({ failAll: true });
    const app = await assessmentApp();
    try {
      const res = await completeDiscovery(app);
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().success, true);
      await settleLedger();
    } finally {
      await app.close();
    }
    // Single attempt (fire-and-forget, no retry storm).
    assert.equal(sent.length, 1);
  });

  test("flag off: no ledger traffic at all", async () => {
    await bridgeToProblemSessionSvc();
    delete process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER;
    const app = await assessmentApp();
    try {
      const res = await completeDiscovery(app);
      assert.equal(res.statusCode, 200, res.body);
      await new Promise((r) => setTimeout(r, 50));
    } finally {
      await app.close();
    }
    assert.equal(sent.length, 0);
  });
});
