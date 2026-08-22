/**
 * Spec 5 (Tutor Agent Operations console) — route-level tests for the
 * persisted lifecycle store and its guarded actions (routes/agentOps.ts),
 * run against the shared table-aware fake drizzle db.
 *
 * Proves:
 *  - stage-based enablement is enforced SERVER-SIDE in contract vocabulary
 *    (enable_shadow [trained/evaluated] → start_canary [shadow] →
 *    raise/lower_traffic [canary/production(/degraded)] → rollback);
 *  - raising a canary to 100% IS the production promotion;
 *  - a persisted non-serving stage withholds the per-tutor gate
 *    (tutor_stage_withheld) — the runtime actually consumes the store;
 *  - recertRequired blocks every stage-advance until cleared WITH a second
 *    approver; clearing an unset hold is refused (no no-op announcements);
 *  - per-tool kill switches upsert real rows, reflect in the readiness
 *    matrix, and reject tools the profile does not carry;
 *  - incidents open/resolve with typed refusals (never silent success);
 *  - step-up enforcement (ADMIN_ENTERPRISE_STEP_UP_AUTH=1): kill-class and
 *    stage mutations without a valid x-step-up-token get a typed 403
 *    STEP_UP_REQUIRED; jtis are single-use (STEP_UP_REPLAYED); pause stays
 *    a role-gated soft stop;
 *  - every mutation demands a reason ≥ 8 chars and returns a receipt
 *    { event, actor, at } echoed from the server, not assumed.
 */
import { describe, it, beforeEach, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  resolveTutorAgentGate,
  _resetTutorControlsCacheForTest,
} from "../src/agent/tutor-controls.js";
import {
  admitByLifecycle,
  rolloutAdmits,
  _resetTutorLifecycleCacheForTest,
} from "../src/agent/tutor-lifecycle.js";
import { makeApp, makeFakeDb, makeState, type FakeDbState } from "./agent-ops-fake-db.js";

const ADMIN_SUB = "99999999-9999-4999-8999-999999999999";
const ADMIN_AUTH = { sub: ADMIN_SUB, role: "PLATFORM_ADMIN", tenantId: "" };

let signJWT: (payload: object, expiresIn?: string) => Promise<string>;

before(async () => {
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
});

beforeEach(() => {
  delete process.env.AGENT_ENABLED_TUTORS;
  process.env.NODE_ENV = "test";
  delete process.env.ENV;
  delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  _resetTutorControlsCacheForTest();
  _resetTutorLifecycleCacheForTest();
});

function ops(state: FakeDbState, auth: Record<string, unknown> | null = ADMIN_AUTH) {
  const db = makeFakeDb(state);
  return { db, app: makeApp(db, auth) };
}

const post = (
  app: ReturnType<typeof makeApp>,
  url: string,
  payload: Record<string, unknown>,
  headers: Record<string, string> = {},
) => app.inject({ method: "POST", url, payload, headers });

describe("lifecycle stage actions — enablement map enforced server-side", () => {
  it("walks the full ladder: trained → shadow → canary → raise → production → rollback", async () => {
    const state = makeState();
    const { db, app } = ops(state);

    // start_canary before shadow: 409 with the blocking rule named.
    const early = await post(app, "/api/tutor/agent/ops/nova/lifecycle/start_canary", {
      reason: "trying to skip shadow entirely",
    });
    assert.equal(early.statusCode, 409);
    assert.equal(early.json().code, "STAGE_ACTION_NOT_ALLOWED");
    assert.equal(early.json().currentStage, "trained");

    // enable_shadow from the registry state (no persisted row yet).
    const shadow = await post(app, "/api/tutor/agent/ops/nova/lifecycle/enable_shadow", {
      reason: "scorecard reviewed, starting shadow",
    });
    assert.equal(shadow.statusCode, 200);
    assert.deepEqual(
      {
        stage: shadow.json().lifecycle.stage,
        rollout: shadow.json().lifecycle.rolloutPercent,
        persisted: shadow.json().lifecycle.persisted,
      },
      { stage: "shadow", rollout: 0, persisted: true },
    );
    // Receipt echoed from the server: event + actor + timestamp.
    assert.equal(shadow.json().receipt.event, "TUTOR_AGENT_OPS_STAGE_CHANGED");
    assert.equal(shadow.json().receipt.actor, ADMIN_SUB);
    assert.ok(typeof shadow.json().receipt.at === "string");

    // Shadow serves no learner-facing traffic — the gate consumes the row.
    _resetTutorLifecycleCacheForTest();
    const gate = await resolveTutorAgentGate("nova", db);
    assert.equal(gate.available, false);
    assert.equal(gate.reasonCode, "tutor_stage_withheld");

    // raise_traffic is not a shadow action.
    const raiseInShadow = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "should be refused here",
      percent: 10,
    });
    assert.equal(raiseInShadow.statusCode, 409);

    // start_canary defaults to 5%.
    const canary = await post(app, "/api/tutor/agent/ops/nova/lifecycle/start_canary", {
      reason: "shadow clean for a week",
    });
    assert.equal(canary.statusCode, 200);
    assert.equal(canary.json().lifecycle.stage, "canary");
    assert.equal(canary.json().lifecycle.rolloutPercent, 5);

    // raise must EXCEED the current rollout.
    const badRaise = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "target below current",
      percent: 5,
    });
    assert.equal(badRaise.statusCode, 400);
    assert.equal(badRaise.json().code, "ROLLOUT_TARGET_INVALID");

    const raise = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "canary metrics healthy",
      percent: 25,
    });
    assert.equal(raise.statusCode, 200);
    assert.equal(raise.json().lifecycle.stage, "canary");
    assert.equal(raise.json().lifecycle.rolloutPercent, 25);

    // Raising a canary to 100% IS the production promotion.
    const promote = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "full rollout approved",
      percent: 100,
    });
    assert.equal(promote.statusCode, 200);
    assert.equal(promote.json().lifecycle.stage, "production");
    assert.equal(promote.json().lifecycle.rolloutPercent, 100);

    // lower must be BELOW current; stage stays production.
    const badLower = await post(app, "/api/tutor/agent/ops/nova/lifecycle/lower_traffic", {
      reason: "target not below current",
      percent: 100,
    });
    assert.equal(badLower.statusCode, 400);
    const lower = await post(app, "/api/tutor/agent/ops/nova/lifecycle/lower_traffic", {
      reason: "latency regression, shrinking blast radius",
      percent: 40,
    });
    assert.equal(lower.statusCode, 200);
    assert.equal(lower.json().lifecycle.stage, "production");
    assert.equal(lower.json().lifecycle.rolloutPercent, 40);

    // Rollback lands on the registry state and names the target honestly.
    const rollback = await post(app, "/api/tutor/agent/ops/nova/lifecycle/rollback_profile", {
      reason: "SEV-2: rolling back to registry state",
    });
    assert.equal(rollback.statusCode, 200);
    assert.equal(rollback.json().lifecycle.stage, "trained");
    assert.equal(rollback.json().lifecycle.rolloutPercent, 0);
    assert.match(String(rollback.json().rollbackTarget), /trained @ 0%/);

    // Persisted non-serving stage refuses agentic at the gate.
    _resetTutorLifecycleCacheForTest();
    const finalGate = await resolveTutorAgentGate("nova", db);
    assert.equal(finalGate.available, false);
    assert.equal(finalGate.reasonCode, "tutor_stage_withheld");
    // One tutor's lifecycle never touches the other thirteen.
    const sageGate = await resolveTutorAgentGate("sage", db);
    assert.equal(sageGate.available, true);
  });

  it("refuses short reasons (REASON_REQUIRED, ≥8 chars) and unknown tutors (404)", async () => {
    const state = makeState();
    const { app } = ops(state);
    const short = await post(app, "/api/tutor/agent/ops/nova/lifecycle/enable_shadow", {
      reason: "  nope  ",
    });
    assert.equal(short.statusCode, 400);
    assert.equal(short.json().code, "REASON_REQUIRED");
    assert.equal(state.lifecycle.size, 0, "no lifecycle row written on refusal");

    const unknown = await post(app, "/api/tutor/agent/ops/zorp/lifecycle/enable_shadow", {
      reason: "not a canonical tutor",
    });
    assert.equal(unknown.statusCode, 404);
  });
});

describe("recertification hold", () => {
  it("blocks stage-advance actions until cleared with a SECOND approver", async () => {
    const state = makeState();
    const { app } = ops(state);
    await post(app, "/api/tutor/agent/ops/nova/lifecycle/enable_shadow", {
      reason: "starting shadow for recert test",
    });
    await post(app, "/api/tutor/agent/ops/nova/lifecycle/start_canary", {
      reason: "canary for recert test",
    });

    const hold = await post(app, "/api/tutor/agent/ops/nova/recert/require", {
      reason: "quarterly recertification window opened",
    });
    assert.equal(hold.statusCode, 200);
    assert.equal(hold.json().lifecycle.recertRequired, true);
    assert.equal(hold.json().receipt.event, "TUTOR_AGENT_OPS_RECERT_REQUIRED");

    // Advance blocked; de-escalation still allowed.
    const raise = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "should be blocked by the hold",
      percent: 50,
    });
    assert.equal(raise.statusCode, 409);
    assert.equal(raise.json().code, "RECERT_REQUIRED");
    const lower = await post(app, "/api/tutor/agent/ops/nova/lifecycle/lower_traffic", {
      reason: "de-escalation stays available under a hold",
      percent: 2,
    });
    assert.equal(lower.statusCode, 200);
    // The stage action must not have silently cleared the hold.
    assert.equal(state.lifecycle.get("nova")?.recertRequired, true);

    // Clearing needs a DISTINCT second approver.
    const noApprover = await post(app, "/api/tutor/agent/ops/nova/recert/clear", {
      reason: "recert complete, clearing hold",
    });
    assert.equal(noApprover.statusCode, 400);
    assert.equal(noApprover.json().code, "SECOND_APPROVER_REQUIRED");
    const selfApprover = await post(app, "/api/tutor/agent/ops/nova/recert/clear", {
      reason: "recert complete, clearing hold",
      secondApprover: ADMIN_SUB,
    });
    assert.equal(selfApprover.statusCode, 400);

    const cleared = await post(app, "/api/tutor/agent/ops/nova/recert/clear", {
      reason: "recert complete, scorecard attached",
      secondApprover: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(cleared.statusCode, 200);
    assert.equal(cleared.json().lifecycle.recertRequired, false);
    assert.equal(cleared.json().secondApprover, "11111111-1111-4111-8111-111111111111");

    const raiseAfter = await post(app, "/api/tutor/agent/ops/nova/lifecycle/raise_traffic", {
      reason: "hold cleared, resuming rollout",
      percent: 10,
    });
    assert.equal(raiseAfter.statusCode, 200);
  });

  it("refuses to clear a hold that is not set (no no-op announcements)", async () => {
    const { app } = ops(makeState());
    const res = await post(app, "/api/tutor/agent/ops/nova/recert/clear", {
      reason: "nothing to clear here",
      secondApprover: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "RECERT_NOT_SET");
  });
});

describe("per-tool kill switches", () => {
  it("disables and re-enables a real domain tool; the matrix reflects it", async () => {
    const state = makeState();
    const { app } = ops(state);

    const disable = await post(app, "/api/tutor/agent/ops/nova/tools/read_math_work/disable", {
      reason: "math recognizer misreading fractions",
    });
    assert.equal(disable.statusCode, 200);
    assert.equal(disable.json().control.disabled, true);
    assert.equal(disable.json().receipt.event, "TUTOR_AGENT_OPS_TOOL_DISABLED");

    const matrix = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/readiness" });
    const nova = (matrix.json().tutors as Array<Record<string, any>>).find(
      (t) => t.tutorKey === "nova",
    )!;
    const tool = (nova.tools as Array<Record<string, unknown>>).find(
      (t) => t.toolId === "read_math_work",
    )!;
    assert.equal(tool.disabled, true);
    assert.equal(tool.reason, "math recognizer misreading fractions");

    const enable = await post(app, "/api/tutor/agent/ops/nova/tools/read_math_work/enable", {
      reason: "recognizer fix deployed and verified",
    });
    assert.equal(enable.statusCode, 200);
    assert.equal(enable.json().control.disabled, false);
    assert.equal(enable.json().receipt.event, "TUTOR_AGENT_OPS_TOOL_ENABLED");
  });

  it("404s for a tool the profile does not carry — a switch must affect something real", async () => {
    const state = makeState();
    const { app } = ops(state);
    // score_pronunciation is echo's tool, not nova's; zzz_tool is nobody's.
    for (const toolId of ["score_pronunciation", "zzz_tool", "get_learner_snapshot"]) {
      const res = await post(app, `/api/tutor/agent/ops/nova/tools/${toolId}/disable`, {
        reason: "should never land anywhere",
      });
      assert.equal(res.statusCode, 404, `${toolId} must 404 on nova`);
      assert.equal(res.json().code, "UNKNOWN_TOOL");
    }
    assert.equal(state.toolControls.size, 0);
  });
});

describe("incidents", () => {
  it("opens, lists, and resolves an incident with typed refusals", async () => {
    const state = makeState();
    const { app } = ops(state);

    const badTitle = await post(app, "/api/tutor/agent/ops/nova/incidents", {
      title: "x",
      reason: "title too short to accept",
    });
    assert.equal(badTitle.statusCode, 400);
    assert.equal(badTitle.json().code, "TITLE_REQUIRED");

    const open = await post(app, "/api/tutor/agent/ops/nova/incidents", {
      title: "Fractions regressions in canary",
      reason: "3 traces show wrong scaffolds on fraction beats",
      traceIds: ["trace-1", "trace-2", 42, null],
    });
    assert.equal(open.statusCode, 200);
    const incident = open.json().incident as Record<string, unknown>;
    assert.equal(incident.status, "open");
    assert.equal(incident.openedBy, ADMIN_SUB);
    // Non-string trace ids are dropped, never coerced.
    assert.deepEqual(incident.traceIds, ["trace-1", "trace-2"]);
    assert.equal(open.json().receipt.event, "TUTOR_AGENT_OPS_INCIDENT_OPENED");

    const list = await app.inject({ method: "GET", url: "/api/tutor/agent/ops/nova/incidents" });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().count, 1);
    assert.equal(list.json().incidents[0].title, "Fractions regressions in canary");

    const resolve = await post(
      app,
      `/api/tutor/agent/ops/nova/incidents/${incident.id}/resolve`,
      { reason: "root-caused: recognizer bug, tool disabled" },
    );
    assert.equal(resolve.statusCode, 200);
    assert.equal(resolve.json().incident.status, "resolved");
    assert.equal(resolve.json().incident.resolvedBy, ADMIN_SUB);
    assert.equal(resolve.json().receipt.event, "TUTOR_AGENT_OPS_INCIDENT_RESOLVED");

    // Resolving again (or a foreign id) is a typed 404, never silent success.
    const again = await post(
      app,
      `/api/tutor/agent/ops/nova/incidents/${incident.id}/resolve`,
      { reason: "already resolved above" },
    );
    assert.equal(again.statusCode, 404);
    assert.equal(again.json().code, "INCIDENT_NOT_OPEN");
  });
});

describe("step-up enforcement (ADMIN_ENTERPRISE_STEP_UP_AUTH=1)", () => {
  const mintStepUp = (jti: string | undefined, sub = ADMIN_SUB, scope = "config:update") =>
    signJWT(
      {
        sub,
        tenantId: "",
        role: "PLATFORM_ADMIN",
        purpose: "step-up",
        token_use: "step_up",
        scope,
        factor: "totp",
        ...(jti ? { jti } : {}),
      },
      "5m",
    );

  it("kill-class and stage mutations 403 STEP_UP_REQUIRED without a token; pause stays role-gated", async () => {
    process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
    const state = makeState();
    const { app } = ops(state);

    for (const url of [
      "/api/tutor/agent/ops/nova/kill",
      "/api/tutor/agent/ops/nova/restore",
      "/api/tutor/agent/ops/nova/lifecycle/enable_shadow",
      "/api/tutor/agent/ops/nova/tools/read_math_work/disable",
    ]) {
      const res = await post(app, url, { reason: "no step-up token presented" });
      assert.equal(res.statusCode, 403, `${url} must refuse without step-up`);
      assert.equal(res.json().code, "STEP_UP_REQUIRED");
    }
    assert.equal(state.controls.size, 0, "no control row written without step-up");
    assert.equal(state.lifecycle.size, 0);
    assert.equal(state.toolControls.size, 0);

    // Pause is a soft stop — deliberately NOT step-up guarded.
    const pause = await post(app, "/api/tutor/agent/ops/nova/pause", {
      reason: "soft stop needs no step-up",
    });
    assert.equal(pause.statusCode, 200);
  });

  it("accepts a valid single-use token, refuses replays and foreign subjects", async () => {
    process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
    const state = makeState();
    const { app } = ops(state);

    const jti = randomUUID();
    const token = await mintStepUp(jti);
    const kill = await post(
      app,
      "/api/tutor/agent/ops/nova/kill",
      { reason: "SEV-1 with fresh step-up" },
      { "x-step-up-token": token },
    );
    assert.equal(kill.statusCode, 200);
    assert.equal(kill.json().control.killSwitch, true);
    assert.equal(kill.json().receipt.event, "TUTOR_AGENT_OPS_KILLED");

    // Replaying the SAME token is refused — jtis are single-use.
    const replay = await post(
      app,
      "/api/tutor/agent/ops/nova/restore",
      { reason: "replaying the spent grant" },
      { "x-step-up-token": token },
    );
    assert.equal(replay.statusCode, 403);
    assert.equal(replay.json().code, "STEP_UP_REPLAYED");

    // A token minted for someone else never authorizes this caller.
    const foreign = await mintStepUp(randomUUID(), "22222222-2222-4222-8222-222222222222");
    const wrongSub = await post(
      app,
      "/api/tutor/agent/ops/nova/restore",
      { reason: "foreign subject token" },
      { "x-step-up-token": foreign },
    );
    assert.equal(wrongSub.statusCode, 403);
    assert.equal(wrongSub.json().code, "STEP_UP_REQUIRED");

    // A jti-less token cannot prove single-use — refused outright.
    const jtiless = await mintStepUp(undefined);
    const noJti = await post(
      app,
      "/api/tutor/agent/ops/nova/restore",
      { reason: "token without a jti" },
      { "x-step-up-token": jtiless },
    );
    assert.equal(noJti.statusCode, 403);

    // A fresh grant works.
    const restore = await post(
      app,
      "/api/tutor/agent/ops/nova/restore",
      { reason: "fresh grant lifts the switch" },
      { "x-step-up-token": await mintStepUp(randomUUID()) },
    );
    assert.equal(restore.statusCode, 200);
    assert.equal(restore.json().control.killSwitch, false);
  });
});

describe("lifecycle admission (unit) — deterministic rollout", () => {
  it("rolloutAdmits is deterministic, monotonic in percent, and honors 0/100", () => {
    const learners = Array.from({ length: 200 }, (_, i) => `learner-${i}-${i * 7}`);
    for (const id of learners) {
      assert.equal(rolloutAdmits(id, 0), false, "0% admits nobody");
      assert.equal(rolloutAdmits(id, 100), true, "100% admits everybody");
      assert.equal(rolloutAdmits(id, 30), rolloutAdmits(id, 30), "stable per learner");
      // Monotonic: raising the percent never evicts an admitted learner.
      if (rolloutAdmits(id, 20)) assert.equal(rolloutAdmits(id, 60), true);
    }
    // Sanity: a mid-range percent admits SOME but not ALL of a large cohort.
    const admitted = learners.filter((id) => rolloutAdmits(id, 50)).length;
    assert.ok(admitted > 0 && admitted < learners.length);
  });

  it("admitByLifecycle: absent row admits (registry governs); stages gate honestly", () => {
    assert.equal(admitByLifecycle(null, "learner-1").admitted, true);
    assert.equal(admitByLifecycle(null, "learner-1").reasonCode, "no_lifecycle_row");

    const base = {
      tutorKey: "nova",
      recertRequired: false,
      reason: "",
      updatedBy: "",
      updatedAt: null,
    };
    const shadow = admitByLifecycle(
      { ...base, stage: "shadow" as const, rolloutPercent: 100 },
      "learner-1",
    );
    assert.equal(shadow.admitted, false);
    assert.equal(shadow.reasonCode, "tutor_stage_withheld");

    const disabled = admitByLifecycle(
      { ...base, stage: "disabled" as const, rolloutPercent: 100 },
      "learner-1",
    );
    assert.equal(disabled.admitted, false);

    const canaryFull = admitByLifecycle(
      { ...base, stage: "canary" as const, rolloutPercent: 100 },
      "learner-1",
    );
    assert.equal(canaryFull.admitted, true);

    const canaryZero = admitByLifecycle(
      { ...base, stage: "canary" as const, rolloutPercent: 0 },
      "learner-1",
    );
    assert.equal(canaryZero.admitted, false);
    assert.equal(canaryZero.reasonCode, "rollout_not_admitted");
  });
});
