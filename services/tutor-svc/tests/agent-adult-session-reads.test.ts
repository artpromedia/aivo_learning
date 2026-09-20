/**
 * Spec 4 — adult session-review reads on the agent session routes:
 *
 *   GET /api/tutor/agent/sessions/:sessionId/actions
 *   GET /api/tutor/agent/sessions/:sessionId/evidence
 *
 * The contract under test:
 *   - ordered adult timeline rows projected from tutor_decision_traces:
 *     {seq, kind, what, why?, at, tier, fallback} with count === trace count;
 *   - `why` is the STORED rationale verbatim — an empty rationale yields an
 *     ABSENT `why`, never an invented one;
 *   - tier maps rung + servingMode into full|checkpoint|deterministic;
 *   - the leak contract: no learner free text (observation digest, prompts,
 *     responses) and no provider/model identifiers ever appear in either
 *     payload;
 *   - `:sessionId` resolves by agent session id OR agentState.lessonRunId;
 *   - evidence returns the ledger rows capped at 5;
 *   - typed 404 for an unknown session; BFF-guard (loadAuthorizedLearner)
 *     is engaged like the memories routes.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorSessions, tutorDecisionTraces, tutorSessionEvidence } from "@aivo/db";
import {
  registerAgentSessionRoutes,
  projectAdultActionRow,
  mostDegradedTier,
} from "../src/routes/agentSession.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const SESSION = "22222222-2222-4222-8222-222222222222";
const LESSON_RUN = "55555555-5555-4555-8555-555555555555";

const SESSION_ROW = {
  id: SESSION,
  tenantId: TENANT,
  learnerId: LEARNER,
  sessionType: "agent_lesson",
  startedAt: new Date("2026-08-10T15:00:00Z"),
  completedAt: new Date("2026-08-10T15:20:00Z"),
  agentState: { tutorKey: "nova", lessonRunId: LESSON_RUN, seq: 4 },
};

/** Raw trace rows as stored — including fields that MUST NOT leak. */
const TRACE_ROWS = [
  {
    seq: 1,
    action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
    rationale: "Two misses on the same regrouping idea.",
    decision: "accepted:insert_scaffold",
    rung: "full",
    servingMode: "aivo_self_hosted",
    fallbackReason: null,
    createdAt: new Date("2026-08-10T15:02:00Z"),
    profileVersion: "1.2.0",
    modelId: "shhh-model-v9",
    observationDigest: "a1b2c3d4a1b2c3d4",
    deploymentId: "deploy-secret-1",
    artifactDigest: "sha256:feedface",
  },
  {
    seq: 2,
    action: { kind: "offer_break", reason: "frustration", duration_seconds: 120 },
    rationale: "",
    decision: "accepted:offer_break",
    rung: "checkpoint",
    servingMode: "hosted_fallback",
    fallbackReason: null,
    createdAt: new Date("2026-08-10T15:06:00Z"),
    profileVersion: "1.2.0",
    modelId: "shhh-model-v9",
    observationDigest: "e5f6a7b8e5f6a7b8",
    deploymentId: "deploy-secret-1",
    artifactDigest: "sha256:feedface",
  },
  {
    seq: 3,
    action: null,
    rationale: "",
    decision: "fallback:timeout",
    rung: "deterministic",
    servingMode: "deterministic_fallback",
    fallbackReason: "timeout",
    createdAt: new Date("2026-08-10T15:09:00Z"),
    profileVersion: null,
    modelId: null,
    observationDigest: "c9d0e1f2c9d0e1f2",
    deploymentId: null,
    artifactDigest: null,
  },
];

const EVIDENCE_ROWS = Array.from({ length: 7 }, (_, i) => ({
  id: `ev-${i + 1}`,
  tenantId: TENANT,
  sessionId: SESSION,
  learnerId: LEARNER,
  skillId: "ccss.3.oa.a.1",
  kind: "worked_example",
  note: `Evidence note ${i + 1}`,
  masteryDelta: 0.02,
  createdAt: new Date(Date.parse("2026-08-10T15:03:00Z") + i * 60_000),
}));

/** Chainable table-aware fake drizzle db (where→orderBy→limit all awaitable). */
function makeFakeDb(opts: { sessionRows?: Record<string, unknown>[]; traceRows?: Record<string, unknown>[]; evidenceRows?: Record<string, unknown>[] } = {}) {
  const resultFor = (table: unknown): Record<string, unknown>[] => {
    if (table === learners) return [{ id: LEARNER, tenantId: TENANT, parentId: "p1", userId: "u1" }];
    if (table === tutorSessions) return opts.sessionRows ?? [];
    if (table === tutorDecisionTraces) return opts.traceRows ?? [];
    if (table === tutorSessionEvidence) return opts.evidenceRows ?? [];
    return [];
  };
  const chain = (rows: Record<string, unknown>[]) => {
    let limited = rows;
    const q: Record<string, unknown> = {
      orderBy: () => q,
      limit: (n: number) => {
        limited = limited.slice(0, n);
        return q;
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(limited).then(resolve, reject),
    };
    return q;
  };
  return {
    select() {
      return {
        from(table: unknown) {
          return { where: () => chain(resultFor(table)) };
        },
      };
    },
    insert() {
      return { values: () => ({ returning: () => Promise.resolve([]) }) };
    },
    update() {
      return { set: () => ({ where: () => Promise.resolve(undefined) }) };
    },
  };
}

function makeApp(db: unknown, auth: Record<string, unknown> = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" }): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as unknown as { auth: unknown }).auth = auth;
  });
  registerAgentSessionRoutes(app, db, {
    async callAiTurn() {
      throw new Error("not used");
    },
    async fetchBrainContext() {
      return {};
    },
    async getCurriculumFocus() {
      return null;
    },
  });
  return app;
}

describe("GET /api/tutor/agent/sessions/:sessionId/actions", () => {
  let app: FastifyInstance;
  beforeEach(() => {
    app = makeApp(makeFakeDb({ sessionRows: [SESSION_ROW], traceRows: TRACE_ROWS }));
  });

  it("returns ordered adult rows with count === trace count", async () => {
    const res = await app.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/actions` });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      sessionId: string;
      tutorKey: string;
      profileVersion: string | null;
      servedTier: string | null;
      count: number;
      actions: Array<Record<string, unknown>>;
    };
    assert.equal(body.sessionId, SESSION);
    assert.equal(body.tutorKey, "nova");
    assert.equal(body.profileVersion, "1.2.0");
    assert.equal(body.count, TRACE_ROWS.length, "count MUST equal trace count");
    assert.equal(body.actions.length, TRACE_ROWS.length);
    assert.deepEqual(body.actions.map((a) => a.seq), [1, 2, 3]);

    const [scaffold, brk, fb] = body.actions;
    assert.equal(scaffold.kind, "insert_scaffold");
    assert.equal(scaffold.what, "Count up from 3.");
    assert.equal(scaffold.why, "Two misses on the same regrouping idea.");
    assert.equal(scaffold.tier, "full");
    assert.equal(scaffold.fallback, false);

    assert.equal(brk.kind, "offer_break");
    assert.equal(brk.what, "2 min");
    assert.equal("why" in brk, false, "empty stored rationale → why ABSENT, never invented");
    assert.equal(brk.tier, "checkpoint");
    assert.equal(brk.fallback, true, "hosted_fallback marks a fallback");

    assert.equal(fb.kind, "fallback");
    assert.equal(fb.what, "");
    assert.equal(fb.tier, "deterministic");
    assert.equal(fb.fallback, true);

    // Session-level served tier = most degraded tier actually reached.
    assert.equal(body.servedTier, "deterministic");
  });

  it("resolves the session by lessonRunId too (the adult page holds the lesson id)", async () => {
    const res = await app.inject({ method: "GET", url: `/api/tutor/agent/sessions/${LESSON_RUN}/actions` });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { sessionId: string }).sessionId, SESSION);
  });

  it("LEAK TEST: no learner content fields, no provider/model identifiers", async () => {
    const res = await app.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/actions` });
    const raw = res.body;
    for (const forbidden of [
      "modelId", "shhh-model", "observationDigest", "a1b2c3d4", "deploymentId",
      "deploy-secret", "artifactDigest", "feedface", "correlationId",
      "learnerResponse", "prompt", "openai", "anthropic", "gemini",
    ]) {
      assert.ok(!raw.includes(forbidden), `payload must not contain "${forbidden}"`);
    }
  });

  it("404s with a typed code for an unknown session", async () => {
    const empty = makeApp(makeFakeDb({ sessionRows: [] }));
    const res = await empty.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/actions` });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, "AGENT_SESSION_NOT_FOUND");
  });

  it("engages the learner-scope guard (403 for an unrelated parent)", async () => {
    const stranger = makeApp(
      makeFakeDb({ sessionRows: [SESSION_ROW], traceRows: TRACE_ROWS }),
      { sub: "someone-else", role: "PARENT", tenantId: TENANT },
    );
    const res = await stranger.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/actions` });
    assert.equal(res.statusCode, 403);
  });
});

describe("GET /api/tutor/agent/sessions/:sessionId/evidence", () => {
  it("returns the ledger rows capped at 5, oldest first", async () => {
    const app = makeApp(makeFakeDb({ sessionRows: [SESSION_ROW], evidenceRows: EVIDENCE_ROWS }));
    const res = await app.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/evidence` });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { count: number; evidence: Array<Record<string, unknown>> };
    assert.equal(body.count, 5, "evidence read is capped at 5/session");
    assert.equal(body.evidence.length, 5);
    assert.deepEqual(body.evidence[0], {
      id: "ev-1",
      skill: "ccss.3.oa.a.1",
      kind: "worked_example",
      text: "Evidence note 1",
      at: "2026-08-10T15:03:00.000Z",
    });
    // masteryDelta / tenant ids are internal — not part of the adult shape.
    assert.ok(!res.body.includes("masteryDelta"));
    assert.ok(!res.body.includes(TENANT));
  });

  it("404s with a typed code for an unknown session", async () => {
    const app = makeApp(makeFakeDb({ sessionRows: [] }));
    const res = await app.inject({ method: "GET", url: `/api/tutor/agent/sessions/${SESSION}/evidence` });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, "AGENT_SESSION_NOT_FOUND");
  });
});

describe("projectAdultActionRow / mostDegradedTier (pure projections)", () => {
  it("maps every action kind's adult-renderable field", () => {
    const base = {
      rationale: "r",
      decision: "accepted:x",
      rung: "full",
      servingMode: "aivo_self_hosted",
      fallbackReason: null,
      createdAt: new Date("2026-08-10T15:00:00Z"),
    };
    assert.equal(projectAdultActionRow({ ...base, seq: 1, action: { kind: "remediate", focus: "regrouping", approach: "worked_example" } }).what, "regrouping");
    assert.equal(projectAdultActionRow({ ...base, seq: 2, action: { kind: "switch_modality", modality: "visual" } }).what, "visual");
    assert.equal(projectAdultActionRow({ ...base, seq: 3, action: { kind: "present_surface", surface_type: "number_line" } }).what, "number_line");
    assert.equal(projectAdultActionRow({ ...base, seq: 4, action: { kind: "end_early", reason: "fatigue showed" } }).what, "fatigue showed");
    assert.equal(projectAdultActionRow({ ...base, seq: 5, action: { kind: "say", text: "Nice regroup!" } }).what, "Nice regroup!");
    assert.equal(projectAdultActionRow({ ...base, seq: 6, action: { kind: "advance" } }).what, "");
    assert.equal(projectAdultActionRow({ ...base, seq: 7, action: { kind: "offer_break", duration_seconds: 45 } }).what, "1 min");
  });

  it("never invents a why and marks unavailable serving as deterministic + fallback", () => {
    const row = projectAdultActionRow({
      seq: 9,
      action: null,
      rationale: "   ",
      decision: "skipped:rung",
      rung: "full",
      servingMode: "unavailable",
      fallbackReason: null,
      createdAt: null,
    });
    assert.equal("why" in row, false);
    assert.equal(row.kind, "skipped");
    assert.equal(row.tier, "deterministic");
    assert.equal(row.fallback, true);
    assert.equal(row.at, null);
  });

  it("mostDegradedTier picks the worst rung reached; null when no rows", () => {
    assert.equal(mostDegradedTier([]), null);
    const mk = (tier: "full" | "checkpoint" | "deterministic") => ({ seq: 1, kind: "advance", what: "", at: null, tier, fallback: false });
    assert.equal(mostDegradedTier([mk("full"), mk("full")]), "full");
    assert.equal(mostDegradedTier([mk("full"), mk("checkpoint")]), "checkpoint");
    assert.equal(mostDegradedTier([mk("checkpoint"), mk("deterministic"), mk("full")]), "deterministic");
  });
});
