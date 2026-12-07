import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { registerAuthHook } from "../src/lib/tenant.js";
import { registerLessonReserveRoutes } from "../src/routes/lesson-reserve.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const LEARNER_A = "33333333-3333-4333-8333-333333333333";
const RESERVE_1 = "44444444-4444-4444-8444-444444444441";
const RESERVE_2 = "44444444-4444-4444-8444-444444444442";
const RESERVE_3 = "44444444-4444-4444-8444-444444444443";
const RESERVE_4 = "44444444-4444-4444-8444-444444444444";
const RESERVE_UNVERIFIED = "44444444-4444-4444-8444-444444444445";
const RESERVE_5 = "44444444-4444-4444-8444-444444444446";
const RESERVE_6 = "44444444-4444-4444-8444-444444444447";

function makeReserveRow(overrides: Record<string, unknown> = {}) {
  const future = new Date(Date.now() + 5 * 86_400_000);
  return {
    id: RESERVE_1,
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "gauss",
    subject: "math",
    format: "lesson_shell",
    skillCode: "MATH.4.NF.A.1",
    objectiveId: "obj-fractions-1",
    gradeTarget: "4",
    rubricVersion: "lesson-v1",
    profileRevision: "brain:brain-fixture:v1",
    learnerContextDigest: "ctx-digest-abc",
    planDay: "2026-11-28",
    generationId: "gen-env-1",
    contentHash: "sha256:abc",
    promptVersion: "prompt-1",
    modelPolicyVersion: "policy-1",
    safetyPolicyVersion: "safety-1",
    groundingKey: "ground-1",
    qualityGateResult: { passed: true },
    safetyGateResult: { passed: true },
    groundingReceipt: { passed: true },
    activityPlan: { deliveryLevel: "4", accommodationsApplied: ["read_aloud", "extended_time"] },
    script: {
      title: "Equivalent Fractions on the Soccer Field",
      steps: [
        {
          id: "step-1",
          kind: "mark",
          prompt: "Which fraction equals 1/2?",
          choices: ["2/4", "1/3", "3/4"],
          correctIndex: 0,
          correctAnswer: "2/4",
          answerKey: "2/4",
        },
      ],
    },
    model: "test-bridge",
    metering: { attribution: "platform" },
    state: "ready",
    claimedSessionId: null,
    claimedAt: null,
    claimRequestKey: null,
    invalidatedReason: null,
    invalidatedAt: null,
    createdAt: new Date("2026-11-27T10:00:00.000Z"),
    expiresAt: future,
    ...overrides,
  };
}

function makeFakeReserveDb(
  rows: Array<Record<string, unknown>>,
  opts: { learnerRows?: Array<Record<string, unknown>> } = {},
) {
  const audits: Array<Record<string, unknown>> = [];
  const updates: Array<Record<string, unknown>> = [];
  const learnerRows = opts.learnerRows ?? [{ id: LEARNER_A, tenantId: TENANT_A, userId: LEARNER_A, gradeLevel: "4" }];
  const liveRows: Record<string, unknown[]> = {
    learners: learnerRows,
    lesson_reserve_items: rows,
    brain_states: [{ id: "brain-fixture", version: 1, approvalStatus: "approved", curriculumAlignment: { grade_band: "4", delivery_level: "4" } }],
    learner_profiles: [{ baselineCompletedAt: new Date() }],
  };

  const db: any = {
    async transaction(fn: (tx: any) => Promise<unknown>) {
      return fn(db);
    },
    execute: withUnmanagedDiscovery(() => ({ rows: [] })),
    select() {
      return {
        from(table: any) {
          const tableName = String(table?.[Symbol.for("drizzle:Name")] ?? table?.name ?? "");
          return {
            where() {
              const result = liveRows[tableName] ?? [];
              return Object.assign(Promise.resolve(result), {
                orderBy() {
                  return Object.assign(Promise.resolve(result), {
                    limit() {
                      return Promise.resolve(result);
                    },
                  });
                },
                limit() {
                  return Promise.resolve(result);
                },
              });
            },
          };
        },
      };
    },
    update() {
      return {
        set(vals: Record<string, unknown>) {
          updates.push(vals);
          if (rows[0]) {
            Object.assign(rows[0], vals);
          }
          return {
            where() {
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    insert() {
      return {
        values(vals: Record<string, unknown>) {
          audits.push(vals);
          return Object.assign(Promise.resolve([vals]), {
            returning() {
              return Promise.resolve([vals]);
            },
          });
        },
      };
    },
    audits,
    updates,
  };
  return db;
}

describe("WS6 — learner lookahead reserve envelope download and offline response sync", () => {
  it("downloads up to 5 ready gate-verified envelopes per subject with answer keys stripped", async () => {
    const rows = [
      makeReserveRow({ id: RESERVE_1, generationId: "env-1" }),
      makeReserveRow({ id: RESERVE_2, generationId: "env-2" }),
      makeReserveRow({ id: RESERVE_UNVERIFIED, generationId: "env-bad", safetyGateResult: { passed: false } }),
      makeReserveRow({ id: RESERVE_3, generationId: "env-3" }),
      makeReserveRow({ id: RESERVE_4, generationId: "env-4" }),
      makeReserveRow({ id: RESERVE_5, generationId: "env-5" }),
      makeReserveRow({ id: RESERVE_6, generationId: "env-6" }),
    ];
    const db = makeFakeReserveDb(rows);
    const app = Fastify();
    registerAuthHook(app);
    registerLessonReserveRoutes(app, db);
    await app.ready();

    const token = await signJWT({
      sub: LEARNER_A,
      tenantId: TENANT_A,
      role: "LEARNER",
      learnerId: LEARNER_A,
    } as never);

    const res = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-reserve/envelopes?learnerId=${LEARNER_A}&tutorSlug=gauss`,
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.targetLessons, 5);
    assert.equal(body.minLessons, 3);
    assert.equal(body.envelopes.length, 5);
    assert.deepEqual(
      body.envelopes.map((e: any) => e.envelopeId),
      ["env-1", "env-2", "env-3", "env-4", "env-5"],
    );
    const step = body.envelopes[0].steps[0];
    assert.equal(step.prompt, "Which fraction equals 1/2?");
    assert.equal("correctIndex" in step, false);
    assert.equal("correctAnswer" in step, false);
    assert.equal("answerKey" in step, false);
    assert.equal(body.envelopes[0].gateReceipts.allPassed, true);
    assert.deepEqual(body.envelopes[0].accommodationsApplied, ["read_aloud", "extended_time"]);

    await app.close();
  });

  it("denies cross-tenant callers requesting another tenant's learner reserve envelopes", async () => {
    // Learner A belongs to TENANT_A, so a query scoped to TENANT_B finds no learner row.
    const db = makeFakeReserveDb([makeReserveRow()], { learnerRows: [] });
    const app = Fastify();
    registerAuthHook(app);
    registerLessonReserveRoutes(app, db);
    await app.ready();

    const otherTenantToken = await signJWT({
      sub: LEARNER_A,
      tenantId: TENANT_B,
      role: "LEARNER",
      learnerId: LEARNER_A,
    } as never);

    const res = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-reserve/envelopes?learnerId=${LEARNER_A}`,
      headers: { authorization: `Bearer ${otherTenantToken}` },
    });

    assert.ok(res.statusCode === 403 || res.statusCode === 404, `expected 403/404, got ${res.statusCode}`);
    await app.close();
  });

  it("replays offline reserve responses idempotently and claims the reserve item once on completion", async () => {
    const row = makeReserveRow();
    const db = makeFakeReserveDb([row]);
    const app = Fastify();
    registerAuthHook(app);
    registerLessonReserveRoutes(app, db);
    await app.ready();

    const token = await signJWT({
      sub: LEARNER_A,
      tenantId: TENANT_A,
      role: "LEARNER",
      learnerId: LEARNER_A,
    } as never);

    const payload = {
      learnerId: LEARNER_A,
      id: "resp-offline-1",
      envelopeId: "gen-env-1",
      reserveItemId: RESERVE_1,
      tutorSlug: "gauss",
      stepId: "step-1",
      response: { selected: "2/4" },
      completed: true,
      recordedAt: "2026-11-27T11:30:00.000Z",
    };

    const first = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-reserve/responses",
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
    assert.equal(first.statusCode, 200);
    assert.deepEqual(first.json(), {
      accepted: true,
      duplicate: false,
      reserveItemId: RESERVE_1,
      state: "claimed",
    });
    assert.equal(db.updates.length, 1);
    assert.equal((db.updates[0]?.metering as any)?.attribution, "learner");
    assert.equal(db.audits.length, 1);

    // Replaying the exact same response ID is idempotent.
    const second = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-reserve/responses",
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
    assert.equal(second.statusCode, 200);
    assert.deepEqual(second.json(), {
      accepted: true,
      duplicate: true,
      reserveItemId: RESERVE_1,
      state: "claimed",
    });
    assert.equal(db.updates.length, 1);
    assert.equal(db.audits.length, 1);

    await app.close();
  });
});
