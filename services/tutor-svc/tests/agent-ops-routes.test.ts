/**
 * Phase 10 — route-level tests for the per-tutor operations API
 * (routes/agentOps.ts), exercising the real Fastify handlers against a
 * table-aware fake drizzle db (same approach as agent-session-route.test.ts).
 *
 * Proves: the 14-tutor readiness matrix shape (honest zeros + "no_traffic"
 * when the window is empty), pause actually blocking resolveTutorAgentGate,
 * the kill/restore round-trip (without clobbering the pause switch),
 * fail-closed tutorKey validation (404), reason enforcement (400), the
 * platform-operator auth gate, and that trace reads never leak learner text.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { tutorAgentControls, tutorDecisionTraces } from "@aivo/db";
import { TUTOR_KEYS } from "@aivo/aivo-intelligence-contracts";
import {
  registerAgentOpsRoutes,
  type TraceAggregateRow,
} from "../src/routes/agentOps.js";
import {
  resolveTutorAgentGate,
  _resetTutorControlsCacheForTest,
} from "../src/agent/tutor-controls.js";

const ADMIN_SUB = "99999999-9999-4999-8999-999999999999";
const SERVICE_AUTH = { sub: "service", role: "service", tenantId: "" };
const ADMIN_AUTH = { sub: ADMIN_SUB, role: "PLATFORM_ADMIN", tenantId: "" };

interface ControlRow {
  tutorKey: string;
  paused: boolean;
  killSwitch: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: Date;
}

interface FakeDbState {
  controls: Map<string, ControlRow>;
  aggRows: TraceAggregateRow[];
  traceRows: Record<string, unknown>[];
  capturedLimits: number[];
  failControlsRead?: boolean;
}

/** Awaitable non-promise so `await db.select().from(table)` works. */
function thenable<T>(rows: T[]) {
  return {
    then<R>(res: (v: T[]) => R, rej?: (e: unknown) => R) {
      return Promise.resolve(rows).then(res, rej);
    },
  };
}

/**
 * Collect bound Param values out of a drizzle condition tree (eq/and build
 * SQL nodes whose queryChunks embed Param{value, encoder}). Lets the fake
 * honour the single-trace route's `where(and(eq(tutorKey), eq(id)))` filter
 * without parsing SQL text.
 */
function drizzleParamValues(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const n = node as { queryChunks?: unknown[]; value?: unknown; encoder?: unknown };
  if (Array.isArray(n.queryChunks)) {
    for (const chunk of n.queryChunks) drizzleParamValues(chunk, out);
  } else if ("value" in n && "encoder" in n) {
    out.push(n.value);
  }
  return out;
}

/** Minimal drizzle fake routed by TABLE IDENTITY. Controls live in a
 *  mutable Map so upserts written by the routes round-trip through
 *  resolveTutorAgentGate's own reads. */
function makeFakeDb(state: FakeDbState) {
  return {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          if (table === tutorAgentControls) {
            if (state.failControlsRead) {
              return {
                then<R>(res: (v: unknown) => R, rej?: (e: unknown) => R) {
                  return Promise.reject(new Error("controls table unavailable")).then(res, rej);
                },
              };
            }
            return thenable([...state.controls.values()]);
          }
          if (table === tutorDecisionTraces) {
            return {
              where(cond: unknown) {
                return {
                  // readiness metrics: grouped aggregate query
                  groupBy: () => Promise.resolve(state.aggRows),
                  // traces endpoint: recent rows, capped
                  orderBy: () => ({
                    limit: (n: number) => {
                      state.capturedLimits.push(n);
                      return Promise.resolve(state.traceRows.slice(0, n));
                    },
                  }),
                  // single-trace endpoint: where(and(eq(tutorKey), eq(id))).limit(1)
                  // — filter by the bound id param so list-then-get round-trips.
                  limit: (n: number) => {
                    const params = drizzleParamValues(cond);
                    return Promise.resolve(
                      state.traceRows.filter((r) => params.includes(r.id)).slice(0, n),
                    );
                  },
                };
              },
            };
          }
          return { where: () => Promise.resolve([]) };
        },
      };
    },
    insert(table: unknown) {
      if (table !== tutorAgentControls) {
        return { values: () => ({ returning: () => Promise.resolve([]) }) };
      }
      return {
        values(v: Record<string, unknown>) {
          return {
            onConflictDoUpdate({ set }: { set: Record<string, unknown> }) {
              return {
                returning() {
                  const key = String(v.tutorKey);
                  const existing = state.controls.get(key);
                  // Upsert semantics: existing row takes only `set`; a fresh
                  // row takes the full insert values over column defaults.
                  const next = (
                    existing
                      ? { ...existing, ...set }
                      : {
                          paused: false,
                          killSwitch: false,
                          reason: "",
                          updatedBy: "",
                          updatedAt: new Date(),
                          ...v,
                        }
                  ) as ControlRow;
                  state.controls.set(key, next);
                  return Promise.resolve([next]);
                },
              };
            },
          };
        },
      };
    },
    // No `transaction`: the hash-chained audit append (appendAudit) throws
    // against this fake, which exercises the routes' best-effort audit path.
  };
}

function makeState(overrides: Partial<FakeDbState> = {}): FakeDbState {
  return {
    controls: new Map(),
    aggRows: [],
    traceRows: [],
    capturedLimits: [],
    ...overrides,
  };
}

function makeApp(db: unknown, auth: Record<string, unknown> | null): FastifyInstance {
  const app = Fastify({ logger: false });
  // Stub the global auth hook's output: agentOps gates on req.auth role.
  app.addHook("onRequest", async (req) => {
    if (auth) (req as { auth?: unknown }).auth = auth;
  });
  registerAgentOpsRoutes(app, db);
  return app;
}

beforeEach(() => {
  // Pin the per-tutor gate to its dev semantics (AGENT_ENABLED_TUTORS unset
  // enables all 14) and drop the module-level controls cache so one test's
  // switch flips can never leak into the next.
  delete process.env.AGENT_ENABLED_TUTORS;
  process.env.NODE_ENV = "test";
  delete process.env.ENV;
  _resetTutorControlsCacheForTest();
});

describe("GET /api/tutor/agent/ops/readiness", () => {
  it("returns one honest row per canonical tutor with computed metrics", async () => {
    const state = makeState({
      aggRows: [
        // nova across two serving modes: 10 turns, 7 accepted, 2 fallbacks,
        // 1 rejected, weighted avg latency (6*120 + 4*80)/10 = 104ms.
        {
          tutorKey: "nova",
          servingMode: "deterministic_fallback",
          turns: 6,
          accepted: 4,
          fallbacks: 2,
          rejected: 0,
          avgLatencyMs: "120",
        },
        {
          tutorKey: "nova",
          servingMode: "aivo_self_hosted",
          turns: 4,
          accepted: 3,
          fallbacks: 0,
          rejected: 1,
          avgLatencyMs: "80",
        },
        // pre-program rows without a serving mode are labelled honestly
        {
          tutorKey: "pixel",
          servingMode: null,
          turns: 2,
          accepted: 2,
          fallbacks: 0,
          rejected: 0,
          avgLatencyMs: "50",
        },
      ],
    });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);
    const res = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      windowDays: number;
      tutors: Array<Record<string, any>>;
    };
    assert.equal(body.windowDays, 7);
    assert.equal(body.tutors.length, 14);
    assert.deepEqual(
      body.tutors.map((t) => t.tutorKey),
      [...TUTOR_KEYS],
    );

    for (const row of body.tutors) {
      // Program-state honesty: registry truth, never upgraded.
      assert.equal(row.profileVersion, "1.0.0");
      // "trained" since campaign camp-aivo-educore-0.1.0-cpu-real-data;
      // the caveat codes carry the honesty (see agent/profiles.ts).
      assert.equal(row.readinessState, "trained");
      assert.equal(row.deploymentStage, "offline");
      assert.equal(row.rolloutPercent, 0);
      assert.deepEqual(row.trainingDatasetManifestIds, [
        `${row.tutorKey}-agent@v1`,
        "shared-fourteen-tutor-mixture@v1",
      ]);
      assert.ok(Array.isArray(row.reasonCodes) && row.reasonCodes.length > 0);
      assert.equal(typeof row.personaVersion, "string");
      assert.equal(typeof row.toolsetVersion, "string");
      assert.equal(typeof row.actionPolicyVersion, "string");
      assert.equal(row.modelFamilyBinding, "aivo-educore");
      assert.ok(Array.isArray(row.domainTools));
      // No control rows exist → both switches honestly off.
      assert.deepEqual(
        { paused: row.control.paused, killSwitch: row.control.killSwitch },
        { paused: false, killSwitch: false },
      );
      // Dev semantics (no AGENT_ENABLED_TUTORS): gate is available.
      assert.equal(row.gate.available, true);
      assert.equal(row.gate.reasonCode, "available");
    }

    const nova = body.tutors.find((t) => t.tutorKey === "nova")!;
    assert.deepEqual(nova.metrics, {
      turns: 10,
      accepted: 7,
      fallbackRate: 0.2,
      invalidActionRate: 0.1,
      avgLatencyMs: 104,
      servingModes: { deterministic_fallback: 6, aivo_self_hosted: 4 },
    });

    const pixel = body.tutors.find((t) => t.tutorKey === "pixel")!;
    assert.deepEqual(pixel.metrics.servingModes, { unrecorded: 2 });

    // Tutors with no traffic report zeros with the explicit note.
    const sage = body.tutors.find((t) => t.tutorKey === "sage")!;
    assert.deepEqual(sage.metrics, {
      turns: 0,
      accepted: 0,
      fallbackRate: 0,
      invalidActionRate: 0,
      avgLatencyMs: 0,
      servingModes: {},
      note: "no_traffic",
    });
  });

  it("is a platform-operator surface: 401 unauthenticated, 403 for other roles", async () => {
    const state = makeState();
    const anon = makeApp(makeFakeDb(state), null);
    const resAnon = await anon.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    assert.equal(resAnon.statusCode, 401);

    const parent = makeApp(makeFakeDb(state), { sub: ADMIN_SUB, role: "PARENT" });
    const resParent = await parent.inject({
      method: "GET",
      url: "/api/tutor/agent/ops/readiness",
    });
    assert.equal(resParent.statusCode, 403);
    const resParentWrite = await parent.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/pause",
      payload: { reason: "nope" },
    });
    assert.equal(resParentWrite.statusCode, 403);

    const admin = makeApp(makeFakeDb(state), ADMIN_AUTH);
    const resAdmin = await admin.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    assert.equal(resAdmin.statusCode, 200);
  });

  it("withholds the matrix (503) when the controls table cannot be read", async () => {
    // Showing every switch as off when the table is unreadable would be a
    // fabricated all-clear — the route must fail loudly instead.
    const app = makeApp(makeFakeDb(makeState({ failControlsRead: true })), SERVICE_AUTH);
    const res = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    assert.equal(res.statusCode, 503);
    assert.match(res.json().error, /withheld/);
  });
});

describe("pause / resume", () => {
  it("pause upserts the control row, records the operator, and blocks resolveTutorAgentGate", async () => {
    const state = makeState();
    const db = makeFakeDb(state);
    const app = makeApp(db, ADMIN_AUTH);

    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/pause",
      payload: { reason: "quality regression in fractions unit" },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, any>;
    assert.equal(body.tutorKey, "nova");
    assert.equal(body.control.paused, true);
    assert.equal(body.control.killSwitch, false);
    assert.equal(body.control.reason, "quality regression in fractions unit");
    assert.equal(body.control.updatedBy, ADMIN_SUB);
    // The response echoes the post-write gate: the switch is already biting.
    assert.equal(body.gate.available, false);
    assert.equal(body.gate.reasonCode, "tutor_paused");

    // The gate itself (as the session-open path calls it) is now blocked.
    _resetTutorControlsCacheForTest();
    const gate = await resolveTutorAgentGate("nova", db);
    assert.equal(gate.available, false);
    assert.equal(gate.reasonCode, "tutor_paused");
    assert.match(gate.reason, /quality regression/);

    // One tutor's pause never touches the other thirteen.
    const sageGate = await resolveTutorAgentGate("sage", db);
    assert.equal(sageGate.available, true);

    // ...and the readiness matrix reflects it.
    const matrix = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    const novaRow = (matrix.json().tutors as Array<Record<string, any>>).find(
      (t) => t.tutorKey === "nova",
    )!;
    assert.equal(novaRow.control.paused, true);
    assert.equal(novaRow.gate.reasonCode, "tutor_paused");

    // Resume lifts the pause and the gate opens again.
    const resume = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/resume",
      payload: { reason: "regression fixed, re-enabling" },
    });
    assert.equal(resume.statusCode, 200);
    assert.equal(resume.json().control.paused, false);
    assert.equal(resume.json().gate.available, true);
    _resetTutorControlsCacheForTest();
    const reopened = await resolveTutorAgentGate("nova", db);
    assert.equal(reopened.available, true);
  });

  it("400s without a non-empty reason and writes nothing", async () => {
    const state = makeState();
    const app = makeApp(makeFakeDb(state), ADMIN_AUTH);
    for (const payload of [{}, { reason: "" }, { reason: "   " }, { reason: 42 }]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutor/agent/ops/nova/pause",
        payload,
      });
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().code, "REASON_REQUIRED");
    }
    assert.equal(state.controls.size, 0, "no control row written on refused requests");
  });

  it("404s for a tutor outside TUTOR_KEYS (fail closed) and writes nothing", async () => {
    const state = makeState();
    const app = makeApp(makeFakeDb(state), ADMIN_AUTH);
    for (const action of ["pause", "resume", "kill", "restore"]) {
      const res = await app.inject({
        method: "POST",
        url: `/api/tutor/agent/ops/zorp/${action}`,
        payload: { reason: "not a canonical tutor" },
      });
      assert.equal(res.statusCode, 404, `${action} must 404 for unknown tutor`);
    }
    assert.equal(state.controls.size, 0);
    const traces = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/zorp/traces" });
    assert.equal(traces.statusCode, 404);
  });
});

describe("kill / restore", () => {
  it("kill engages the hard switch on a never-controlled tutor; restore lifts it", async () => {
    const state = makeState();
    const db = makeFakeDb(state);
    const app = makeApp(db, SERVICE_AUTH);

    const kill = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/echo/kill",
      payload: { reason: "safety incident SEV-1" },
    });
    assert.equal(kill.statusCode, 200);
    const killBody = kill.json() as Record<string, any>;
    assert.equal(killBody.control.killSwitch, true);
    assert.equal(killBody.control.paused, false);
    assert.equal(killBody.gate.available, false);
    assert.equal(killBody.gate.reasonCode, "tutor_kill_switch");

    _resetTutorControlsCacheForTest();
    const gate = await resolveTutorAgentGate("echo", db);
    assert.equal(gate.available, false);
    assert.equal(gate.reasonCode, "tutor_kill_switch");

    const restore = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/echo/restore",
      payload: { reason: "incident resolved, postmortem filed" },
    });
    assert.equal(restore.statusCode, 200);
    assert.equal(restore.json().control.killSwitch, false);
    assert.equal(restore.json().gate.available, true);

    _resetTutorControlsCacheForTest();
    const reopened = await resolveTutorAgentGate("echo", db);
    assert.equal(reopened.available, true);
  });

  it("kill and restore never clobber the pause switch", async () => {
    const state = makeState();
    const db = makeFakeDb(state);
    const app = makeApp(db, ADMIN_AUTH);

    await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/pause",
      payload: { reason: "soft stop first" },
    });
    const kill = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/kill",
      payload: { reason: "then the hard switch" },
    });
    assert.deepEqual(
      { paused: kill.json().control.paused, killSwitch: kill.json().control.killSwitch },
      { paused: true, killSwitch: true },
    );

    // Restoring the kill switch must leave the earlier pause standing —
    // the tutor stays withheld until an explicit resume.
    const restore = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/ops/nova/restore",
      payload: { reason: "hard switch lifted" },
    });
    assert.deepEqual(
      { paused: restore.json().control.paused, killSwitch: restore.json().control.killSwitch },
      { paused: true, killSwitch: false },
    );
    assert.equal(restore.json().gate.reasonCode, "tutor_paused");
  });
});

// Shared by the traces-list and single-trace suites.
const RAW_TRACES: Record<string, unknown>[] = [
    {
      id: "trace-1",
      seq: 3,
      decision: "accepted:insert_scaffold",
      rung: "full",
      servingMode: "deterministic_fallback",
      fallbackReason: null,
      profileVersion: "1.0.0",
      latencyMs: 42,
      createdAt: "2026-08-11T10:00:00.000Z",
      // Envelope bindings (safe metadata — the single-trace read returns them):
      policyVersion: "standard@1",
      promptVersion: "agent-turn/2026-08-13.2",
      modelId: "aivo-educore",
      deploymentId: "dep_edu_001",
      artifactDigest: "sha256:feedfacefeedface",
      correlationId: "corr-abc-123",
      // Learner-content fields that must NEVER reach the ops surface:
      rationale: "learner said SECRET_LEARNER_UTTERANCE about their pet",
      observationDigest: "deadbeefdeadbeef",
      action: { kind: "insert_scaffold", scaffold: "SECRET_SCAFFOLD_FREETEXT" },
      learnerId: "SECRET_LEARNER_ID",
      sessionId: "SECRET_SESSION_ID",
      tenantId: "SECRET_TENANT_ID",
    },
    {
      id: "trace-2",
      seq: 2,
      decision: "fallback:transport",
      rung: "lite",
      servingMode: null,
      fallbackReason: "timeout",
      profileVersion: null,
      latencyMs: 900,
      createdAt: "2026-08-11T09:59:00.000Z",
      rationale: "",
      action: null,
    },
    {
      id: "trace-3",
      seq: 1,
      decision: "rejected:not_in_policy",
      rung: "full",
      servingMode: "hosted_fallback",
      fallbackReason: null,
      profileVersion: "1.0.0",
      latencyMs: 120,
      createdAt: "2026-08-11T09:58:00.000Z",
      rationale: "SECRET_RATIONALE_TEXT",
      action: { kind: "end_early", note: "SECRET_NOTE" },
    },
  ];

describe("GET /api/tutor/agent/ops/:tutorKey/traces", () => {
  it("returns only the sanitised allowlist — never rationale or action payloads", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);
    const res = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces" });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { tutorKey: string; count: number; traces: Array<Record<string, unknown>> };
    assert.equal(body.tutorKey, "nova");
    assert.equal(body.count, 3);
    assert.equal(state.capturedLimits[0], 50, "default limit is 50");

    assert.deepEqual(body.traces[0], {
      id: "trace-1",
      seq: 3,
      decision: "accepted:insert_scaffold",
      rung: "full",
      servingMode: "deterministic_fallback",
      fallbackReason: null,
      profileVersion: "1.0.0",
      latencyMs: 42,
      createdAt: "2026-08-11T10:00:00.000Z",
      actionKind: "insert_scaffold",
    });
    // Fallback turn: no action → actionKind is an honest null.
    assert.equal(body.traces[1].actionKind, null);
    assert.equal(body.traces[1].fallbackReason, "timeout");
    assert.equal(body.traces[2].actionKind, "end_early");

    // Nothing anywhere in the payload carries learner/free-text content.
    // (`actionKind: "insert_scaffold"` is a policy token and legitimately
    // contains the word — check for the JSON KEYS of the excluded fields.)
    const wire = JSON.stringify(body);
    assert.ok(!wire.includes("SECRET_"), "learner content leaked to the ops surface");
    assert.ok(!wire.includes('"rationale"'));
    assert.ok(!wire.includes('"observationDigest"'));
    assert.ok(!wire.includes('"scaffold"'));
    assert.ok(!wire.includes('"note"'));
    assert.ok(!wire.includes('"action"'));
  });

  it("clamps the limit parameter to [1, 200]", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);

    const two = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces?limit=2" });
    assert.equal(two.json().count, 2);
    await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces?limit=99999" });
    await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces?limit=0" });
    await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces?limit=banana" });
    assert.deepEqual(state.capturedLimits, [2, 200, 1, 50]);
  });
});

describe("GET /api/tutor/agent/ops/:tutorKey/traces/:traceId", () => {
  it("list-then-get-by-id returns ONE sanitised trace with envelope bindings — never learner text", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);

    // The console flow: read the list, follow a row to its trace page.
    const list = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces" });
    assert.equal(list.statusCode, 200);
    const firstId = (list.json().traces as Array<{ id: string }>)[0].id;
    assert.equal(firstId, "trace-1");

    const res = await app.inject({
      method: "GET",
      url: `/api/tutor/agent/ops/nova/traces/${firstId}`,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { tutorKey: string; trace: Record<string, unknown> };
    assert.equal(body.tutorKey, "nova");
    // Exact projection: the list allowlist PLUS the envelope-binding fields.
    assert.deepEqual(body.trace, {
      id: "trace-1",
      seq: 3,
      decision: "accepted:insert_scaffold",
      rung: "full",
      servingMode: "deterministic_fallback",
      fallbackReason: null,
      profileVersion: "1.0.0",
      latencyMs: 42,
      createdAt: "2026-08-11T10:00:00.000Z",
      actionKind: "insert_scaffold",
      policyVersion: "standard@1",
      promptVersion: "agent-turn/2026-08-13.2",
      modelId: "aivo-educore",
      deploymentId: "dep_edu_001",
      artifactDigest: "sha256:feedfacefeedface",
      correlationId: "corr-abc-123",
    });

    // Nothing anywhere carries learner content or the excluded field keys.
    const wire = JSON.stringify(body);
    assert.ok(!wire.includes("SECRET_"), "learner content leaked to the single-trace read");
    assert.ok(!wire.includes('"rationale"'));
    assert.ok(!wire.includes('"observationDigest"'));
    assert.ok(!wire.includes('"action"'));
    assert.ok(!wire.includes('"learnerId"'));
    assert.ok(!wire.includes('"sessionId"'));
    assert.ok(!wire.includes('"tenantId"'));
  });

  it("nulls absent envelope bindings honestly (pre-program rows)", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);
    const res = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/traces/trace-2" });
    assert.equal(res.statusCode, 200);
    const trace = res.json().trace as Record<string, unknown>;
    assert.equal(trace.policyVersion, null);
    assert.equal(trace.modelId, null);
    assert.equal(trace.deploymentId, null);
    assert.equal(trace.actionKind, null);
    assert.equal(trace.fallbackReason, "timeout");
  });

  it("404s with a typed code when the trace does not exist", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), ADMIN_AUTH);
    const res = await app.inject({
      method: "GET",
      url: "/api/tutor/agent/ops/nova/traces/no-such-trace",
    });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, "TRACE_NOT_FOUND");
  });

  it("404s for a non-canonical tutor and stays a platform-operator surface", async () => {
    const state = makeState({ traceRows: RAW_TRACES });
    const app = makeApp(makeFakeDb(state), SERVICE_AUTH);
    const unknownTutor = await app.inject({
      method: "GET",
      url: "/api/tutor/agent/ops/zorp/traces/trace-1",
    });
    assert.equal(unknownTutor.statusCode, 404);

    const parent = makeApp(makeFakeDb(state), { sub: ADMIN_SUB, role: "PARENT" });
    const forbidden = await parent.inject({
      method: "GET",
      url: "/api/tutor/agent/ops/nova/traces/trace-1",
    });
    assert.equal(forbidden.statusCode, 403);
  });
});
