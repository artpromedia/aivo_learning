/**
 * Curriculum-Mode E2E — lesson-run curriculum provenance.
 *
 * Proves that creating a lesson run (POST /api/learning/sessions):
 *   1. consumes the shared brain-svc curriculum-context resolver, and
 *   2. persists the resolved mode/source/provenance onto the lesson_sessions
 *      row — so "why this lesson / which curriculum / grade+term / mode" is
 *      answerable from stored data, and
 *   3. records a clearly-marked degraded provenance (never a silent blank)
 *      when the resolver is unavailable.
 */

process.env.NODE_ENV = "test";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.LEARNING_SVC_FAIL_OPEN = "true";

import { describe, it, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;

function installFetchStub(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response> | Error,
) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    const out = await handler(url, init);
    if (out instanceof Error) throw out;
    return out;
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

const LEARNER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TENANT_ID = "00000000-0000-0000-0000-000000000000";
const TUTOR_SKU = "ADDON_TUTOR_MATH";
const INTERNAL_HEADERS = {
  "x-internal-service": "learning-svc-test",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

// Fake DB that records every inserted row so the test can pick out the
// lesson_sessions insert (the route also inserts lesson_content afterwards).
function makeDb(captured: { rows: any[] }) {
  return {
    select() {
      return { from: () => ({ where: async () => [{ tenantId: TENANT_ID, gradeLevel: "4" }] }) };
    },
    insert() {
      return {
        values(v: any) {
          const row = { id: "test-session-1", ...v };
          captured.rows.push(row);
          return { returning: async () => [row] };
        },
      };
    },
    update() {
      return { set() { return { where: async () => undefined }; } };
    },
  } as any;
}

// The lesson_sessions insert is the one carrying provenance columns.
function sessionRow(captured: { rows: any[] }): any {
  return captured.rows.find((r) => r && "deliveryMode" in r);
}

const RESOLVED_CONTEXT = {
  learnerId: LEARNER_ID,
  subject: "math",
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumSource: "school_curriculum",
  curriculumSourceId: "school-9",
  gradeLevel: "4",
  standards: ["4.NF.A.1"],
  provenance: {
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "school_curriculum",
    framework: "Common Core State Standards",
    gradeLevel: "4",
    termNumber: 1,
    unit: "Fractions",
    standardCodes: ["4.NF.A.1"],
    pacingPlanId: "plan-1",
    pacingWeekId: "week-5",
    effectiveDate: "2025-10-01",
    degradationReason: null,
  },
  degradationReason: null,
};

let registerSessionRoutes: (app: FastifyInstance, db: any) => void;

before(async () => {
  ({ registerSessionRoutes } = await import("../sessions.js"));
});

async function buildApp(captured: { rows: any[] }): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, makeDb(captured));
  await app.ready();
  return app;
}

describe("learning-svc lesson-run curriculum provenance", () => {
  afterEach(() => restoreFetch());

  it("persists the resolved curriculum context as provenance on the lesson run", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      if (url.includes("/api/brain/")) return jsonResponse({ curriculumAlignment: { grade_band: "4" } }); // brain-svc: camelCased top-level, no `state` wrapper
      return jsonResponse({});
    });
    const captured: { rows: any[] } = { rows: [] };
    const app = await buildApp(captured);
    try {
      await app.inject({
        method: "POST",
        url: "/api/learning/sessions",
        headers: INTERNAL_HEADERS,
        payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
      });
    } finally {
      await app.close();
    }
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should have been inserted");
    assert.equal(row.schoolingMode, "in_school");
    assert.equal(row.deliveryMode, "school_sync");
    assert.equal(row.curriculumSource, "school_curriculum");
    assert.equal(row.pacingPlanId, "plan-1");
    assert.equal(row.pacingWeekId, "week-5");
    assert.equal(row.effectiveDate, "2025-10-01");
    // Full provenance blob is stored verbatim so "why this lesson" is answerable.
    assert.deepEqual(row.curriculumProvenance, RESOLVED_CONTEXT.provenance);
  });

  it("persists the APPROVED brain/profile revision identity on the lesson run (AIVO-P1-11)", async () => {
    let brainUrl = "";
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      if (url.includes("/api/brain/")) {
        brainUrl = url;
        // brain-svc camelCases top-level keys; the route snake_cases them back.
        return jsonResponse({
          id: "bs_77",
          version: 3,
          approvalStatus: "approved",
          learningProfileRevisionId: "rev_42",
          curriculumAlignment: { grade_band: "4" },
        });
      }
      return jsonResponse({});
    });
    const captured: { rows: any[] } = { rows: [] };
    const app = await buildApp(captured);
    try {
      await app.inject({
        method: "POST",
        url: "/api/learning/sessions",
        headers: INTERNAL_HEADERS,
        payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
      });
    } finally {
      await app.close();
    }
    // Consumption is approved-only: latest-wins would let an unapproved
    // revision shape instruction before any human approved it.
    assert.ok(brainUrl.includes("approved=true"), `expected approved=true in ${brainUrl}`);
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should have been inserted");
    assert.equal(row.brainStateId, "bs_77");
    assert.equal(row.brainVersion, 3);
    assert.equal(row.brainApprovalStatus, "approved");
    assert.equal(row.profileRevisionId, "rev_42");
  });

  it("records NULL provenance — never fabricated — when the brain is degraded", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      if (url.includes("/api/brain/")) return jsonResponse({ detail: "No approved brain revision" }, { status: 404 });
      return jsonResponse({});
    });
    const captured: { rows: any[] } = { rows: [] };
    const app = await buildApp(captured);
    try {
      await app.inject({
        method: "POST",
        url: "/api/learning/sessions",
        headers: INTERNAL_HEADERS,
        payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
      });
    } finally {
      await app.close();
    }
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should have been inserted");
    assert.equal(row.brainStateId, null);
    assert.equal(row.brainVersion, null);
    assert.equal(row.brainApprovalStatus, null);
    assert.equal(row.profileRevisionId, null);
  });

  it("calls the resolver with a service token and the subject", async () => {
    let seenUrl = "";
    let seenToken: string | null = null;
    installFetchStub((url, init) => {
      if (url.includes("/curriculum-context")) {
        seenUrl = url;
        seenToken = (init?.headers as Record<string, string> | undefined)?.["X-Service-Token"] ?? null;
        return jsonResponse(RESOLVED_CONTEXT);
      }
      if (url.includes("/api/brain/")) return jsonResponse({ state: {} });
      return jsonResponse({});
    });
    const captured: { rows: any[] } = { rows: [] };
    const app = await buildApp(captured);
    try {
      await app.inject({
        method: "POST",
        url: "/api/learning/sessions",
        headers: INTERNAL_HEADERS,
        payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
      });
    } finally {
      await app.close();
    }
    // tutorSku ADDON_TUTOR_MATH → subject "Mathematics"; the resolver is called
    // with the learning-svc subject so pacing/plan lookups stay consistent.
    assert.ok(
      seenUrl.toLowerCase().includes("subject=math"),
      `expected math subject in resolver URL, got ${seenUrl}`,
    );
    assert.equal(seenToken, "test-internal-token");
  });

  it("records a clearly-marked degraded provenance when the resolver is unavailable", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return new Error("ECONNREFUSED");
      if (url.includes("/api/brain/")) return jsonResponse({ curriculumAlignment: { grade_band: "4" } }); // brain-svc: camelCased top-level, no `state` wrapper
      return jsonResponse({});
    });
    const captured: { rows: any[] } = { rows: [] };
    const app = await buildApp(captured);
    try {
      await app.inject({
        method: "POST",
        url: "/api/learning/sessions",
        headers: INTERNAL_HEADERS,
        payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
      });
    } finally {
      await app.close();
    }
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should still be inserted (fail-open)");
    assert.equal(row.deliveryMode, "degraded_fallback");
    assert.equal(row.curriculumSource, "grade_level_fallback");
    assert.equal(
      (row.curriculumProvenance as Record<string, unknown>).degradationReason,
      "resolver_unavailable",
    );
  });
});
