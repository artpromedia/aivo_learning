/**
 * F13 — route-level tests for POST /api/tutor/agent/session/:sessionId/outcome.
 *
 * The outcome route accepts ONLY scoring-receipt references (or adult
 * observations from adult callers) and derives every verdict server-side:
 *
 *   - inline client scores (isCorrect/score/hintsUsed) → 422
 *     client_scored_observation_rejected;
 *   - a foreign/unknown receipt → 422 unverified_observation, nothing
 *     persisted;
 *   - LEARNER callers → 403 (no self-certified mastery);
 *   - resolved receipts land as deterministic_scorer + receipt:<id>
 *     signal sources;
 *   - misconception escalation past "suspected" needs an adult caller or
 *     a receipt on the same segment.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  learnerAccessGrants,
  learners,
  lessonSessions,
  lessonShellEvents,
  tutorOutcomeReceiptClaims,
  tutorLearningPlans,
  tutorOutcomeRecords,
  tutorScoringReceipts,
  tutorSessions,
  auditEvents,
} from "@aivo/db";
import type { TutorLearningPlanV2, TutorOutcomeRecordV1 } from "@aivo/aivo-intelligence-contracts";
import { registerLearningPlanRoutes } from "../src/routes/learningPlan.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { composeOutcomeRecord } from "../src/agent/outcome-updater.js";
import { novaPedagogyPack } from "../src/agent/pedagogy/nova.pedagogy.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import { objectiveFixturePack } from "./helpers/objective-fixture-pack.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const PARENT = "44444444-4444-4444-8444-444444444444";
const CAREGIVER = "55555555-5555-4555-8555-555555555555";
const LEARNER_USER = "66666666-6666-4666-8666-666666666666";
const OTHER_LEARNER = "77777777-7777-4777-8777-777777777777";
const RECEIPT_1 = "88888888-8888-4888-8888-888888888888";
const RECEIPT_2 = "88888888-8888-4888-8888-888888888899";
const SHELL_SESSION = "99999999-9999-4999-8999-999999999999";
const SHELL_EVENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NOW = () => new Date("2026-09-01T12:00:00Z");

function makePlan(): TutorLearningPlanV2 {
  const state = buildAdaptiveStateV2({
    brainContext: {
      grade_band: "K",
      functioning_level_profile: { level: "SUPPORTED" },
      mastery_levels: {},
    },
    functioningLevel: "SUPPORTED",
    def: mathTutor,
    aiPersonalizationConsent: false,
    now: NOW,
  });
  let n = 0;
  return composeLearningPlan({
    tutorKey: "nova",
    def: mathTutor,
    pedagogyPack: novaPedagogyPack,
    contentPack: objectiveFixturePack(),
    adaptiveState: state,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    now: NOW,
    idFactory: () => `lp-${++n}`,
  });
}

const LEARNER_ROW = {
  id: LEARNER,
  tenantId: TENANT,
  parentId: PARENT,
  userId: LEARNER_USER,
  schoolId: null,
  districtId: null,
};

interface Captured {
  outcomeRecordInserts: Record<string, unknown>[];
  planUpdates: Record<string, unknown>[];
  auditInserts: Record<string, unknown>[];
}

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

function makeFakeDb(opts: {
  captured: Captured;
  plan: TutorLearningPlanV2;
  receiptRows?: Record<string, unknown>[];
  /** One queue entry per tutorScoringReceipts SELECT (multi-receipt tests);
   *  takes precedence over receiptRows when provided. */
  receiptQueues?: unknown[][];
  /** One queue entry per lessonShellEvents SELECT (answer, then scaffolds). */
  lessonShellQueues?: unknown[][];
  outcomeRecordRows?: Record<string, unknown>[];
  grantRows?: Record<string, unknown>[];
  /** Simulate losing the unique-index arbitration to a concurrent close:
   *  the insert lands nothing and the winner's row becomes visible. */
  outcomeInsertConflicts?: boolean;
  /** lesson_sessions rows (the served lesson the shell steps belong to). */
  lessonRows?: Record<string, unknown>[];
  /** Pre-existing receipt claims (migration 0321). */
  claimRows?: Array<Record<string, unknown>>;
  /** The agent session's bound lesson run (agentState.lessonRunId). */
  lessonRunId?: string | null;
}) {
  const claimRows = opts.claimRows ?? [];
  const shellQueues = [...(opts.lessonShellQueues ?? [])];
  const receiptQueues = opts.receiptQueues ? [...opts.receiptQueues] : null;
  const outcomeRows = [...(opts.outcomeRecordRows ?? [])];
  const sessionRow = {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    sessionType: "agent_lesson",
    completedAt: null,
    startedAt: new Date("2026-09-01T12:00:00Z"),
    agentState: {
      tutorKey: "nova",
      negotiatedLevel: "SUPPORTED",
      lessonRunId: opts.lessonRunId === undefined ? SHELL_SESSION : opts.lessonRunId,
    },
  };
  const planRow = {
    id: "plan-row-1",
    planId: opts.plan.planId,
    planVersion: opts.plan.planVersion,
    status: "active",
    document: opts.plan,
  };
  const db: any = {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          if (table === tutorSessions) return rowChain(() => [sessionRow]);
          if (table === learners) return rowChain(() => [LEARNER_ROW]);
          if (table === tutorLearningPlans) return rowChain(() => [planRow]);
          if (table === tutorOutcomeRecords) return rowChain(() => outcomeRows);
          if (table === tutorScoringReceipts) {
            if (receiptQueues) {
              const rows = receiptQueues.length > 0 ? receiptQueues.shift()! : [];
              return rowChain(() => rows as unknown[]);
            }
            return rowChain(() => opts.receiptRows ?? []);
          }
          if (table === lessonShellEvents) {
            const rows = shellQueues.length > 0 ? shellQueues.shift()! : [];
            return rowChain(() => rows);
          }
          if (table === learnerAccessGrants) return rowChain(() => opts.grantRows ?? []);
          if (table === lessonSessions) return rowChain(() => opts.lessonRows ?? []);
          if (table === tutorOutcomeReceiptClaims) return rowChain(() => claimRows);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === tutorOutcomeRecords) {
            // The route inserts through the unique-index arbiter
            // (onConflictDoNothing on tutor_outcome_records_session_uq).
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (opts.outcomeInsertConflicts) {
                    // Concurrent close committed first: this insert lands
                    // nothing and its row is what re-selects afterwards.
                    outcomeRows.push({ id: "winner-1", sessionId: SESSION, completeness: "provisional", summaryRevision: 1 });
                    return Promise.resolve([]);
                  }
                  opts.captured.outcomeRecordInserts.push(v);
                  return Promise.resolve([{ id: "outcome-1", ...v }]);
                },
              }),
            };
          }
          if (table === auditEvents) {
            opts.captured.auditInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          if (table === tutorOutcomeReceiptClaims) {
            // UNIQUE (tenant_id, receipt_key) arbiter.
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (claimRows.some((c) => c.receiptKey === v.receiptKey)) return Promise.resolve([]);
                  claimRows.push(v);
                  return Promise.resolve([{ id: `claim-${claimRows.length}` }]);
                },
              }),
            };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          if (table === tutorLearningPlans) opts.captured.planUpdates.push(values);
          if (table === tutorOutcomeRecords) {
            // CAS enrichment of a provisional record (summary_revision).
            const row = outcomeRows[0] as Record<string, unknown> | undefined;
            const ok = !!row && row.completeness === "provisional";
            if (ok) {
              opts.captured.outcomeRecordInserts.push({ ...row, ...values, enrichedFrom: row!.id });
              Object.assign(row!, values);
            }
            return { where: () => ({ returning: () => Promise.resolve(ok ? [{ id: row!.id }] : []) }) };
          }
          return {
            where: () => ({
              returning: () => Promise.resolve([]),
              then: <R>(res: (v: unknown) => R, rej?: (e: unknown) => R) =>
                Promise.resolve(undefined).then(res, rej),
            }),
          };
        },
      };
    },
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: async () => [],
  };
  return db;
}

type Auth = Record<string, unknown>;
const SERVICE_AUTH: Auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
const PARENT_AUTH: Auth = { sub: PARENT, role: "PARENT", tenantId: TENANT };
const CAREGIVER_AUTH: Auth = { sub: CAREGIVER, role: "CAREGIVER", tenantId: TENANT };
const LEARNER_AUTH: Auth = { sub: LEARNER_USER, role: "LEARNER", tenantId: TENANT };

function makeApp(db: any, auth: Auth): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerLearningPlanRoutes(app, db);
  return app;
}

function segId(plan: TutorLearningPlanV2, phase: string): string {
  return plan.segments.find((s) => s.phase === phase)!.segmentId;
}

const validReceiptRow = () => ({
  id: RECEIPT_1,
  tenantId: TENANT,
  learnerId: LEARNER,
  sessionId: SESSION,
  tutorKey: "nova",
  surfaceId: "surf-1",
  segmentId: null,
  scoringMode: "exact",
  correct: true,
  score: 1,
  responseDigest: "f".repeat(64),
  createdAt: new Date("2026-09-01T12:20:00Z"),
});

const postOutcome = (app: FastifyInstance, payload: Record<string, unknown>) =>
  app.inject({
    method: "POST",
    url: `/api/tutor/agent/session/${SESSION}/outcome`,
    payload,
  });

describe("POST /outcome — receipt-reference contract (F13)", () => {
  it("403s LEARNER callers outright: no self-certified outcomes", async () => {
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(makeFakeDb({ captured, plan: makePlan() }), LEARNER_AUTH);
    const res = await postOutcome(app, { observations: [] });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "learner_caller_forbidden");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("422s inline client-scored observations (isCorrect/score/hintsUsed)", async () => {
    const plan = makePlan();
    for (const poison of [
      { isCorrect: true },
      { correct: true },
      { score: 1 },
      { hintsUsed: 0 },
      { scaffoldsUsed: 0 },
    ]) {
      const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
      const app = makeApp(
        makeFakeDb({ captured, plan, receiptRows: [validReceiptRow()] }),
        SERVICE_AUTH,
      );
      const res = await postOutcome(app, {
        observations: [
          {
            segmentId: segId(plan, "independent_practice"),
            receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
            ...poison,
          },
        ],
      });
      assert.equal(res.statusCode, 422, JSON.stringify(poison));
      assert.equal(res.json().code, "client_scored_observation_rejected");
      assert.equal(captured.outcomeRecordInserts.length, 0);
    }
  });

  it("422s an unknown receipt and persists nothing", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(makeFakeDb({ captured, plan, receiptRows: [] }), SERVICE_AUTH);
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "unverified_observation");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("422s a receipt that belongs to another learner (re-verified in code, not just SQL)", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const foreign = { ...validReceiptRow(), learnerId: OTHER_LEARNER };
    const app = makeApp(makeFakeDb({ captured, plan, receiptRows: [foreign] }), SERVICE_AUTH);
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "unverified_observation");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("422s a receipt bound to a different session (stale/cross-session)", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const stale = { ...validReceiptRow(), sessionId: OTHER_LEARNER };
    const app = makeApp(makeFakeDb({ captured, plan, receiptRows: [stale] }), SERVICE_AUTH);
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "unverified_observation");
  });

  it("resolves a valid receipt: verdict is the SERVER row, sources cite the receipt", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({ captured, plan, receiptRows: [validReceiptRow()] }),
      SERVICE_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { created: boolean; outcomeRecordId: string | null };
    assert.equal(body.created, true);
    assert.equal(captured.outcomeRecordInserts.length, 1);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    assert.equal(document.masteryEvidence.length, 1);
    const evidence = document.masteryEvidence[0]!;
    assert.ok(evidence.signalSources.includes("deterministic_scorer"));
    assert.ok(evidence.signalSources.includes(`receipt:${RECEIPT_1}`));
    assert.equal(evidence.result, "demonstrated");
    assert.equal(evidence.evidenceChannel, "independent");
    // The digest and timestamp come from the receipt row, not the body.
    assert.equal(evidence.observedAt, "2026-09-01T12:20:00.000Z");
  });

  it("resolves a lesson-shell step: verdict from the event row, scaffolds from siblings", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const answerEvent = {
      id: SHELL_EVENT,
      lessonSessionId: SHELL_SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      eventType: "answer_correct",
      stepId: "step-3",
      clientEventId: "evt-9",
      createdAt: new Date("2026-09-01T12:21:00Z"),
    };
    const app = makeApp(
      makeFakeDb({
        captured,
        plan,
        lessonShellQueues: [
          [answerEvent],
          [
            { id: "sc-1", eventType: "scaffold_applied" },
            { id: "sc-2", eventType: "scaffold_applied" },
          ],
        ],
        lessonRows: [
          {
            id: SHELL_SESSION,
            learnerId: LEARNER,
            sessionData: { lessonShell: { lesson: { skillCode: "MATH.K.CC", steps: [{ id: "step-3", stage: "practice" }] } } },
          },
        ],
      }),
      SERVICE_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: {
            kind: "lesson_shell_step",
            lessonSessionId: SHELL_SESSION,
            stepId: "step-3",
            clientEventId: "evt-9",
          },
        },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    const evidence = document.masteryEvidence[0]!;
    assert.ok(evidence.signalSources.includes(`receipt:${SHELL_EVENT}`));
    // Two scaffold_applied siblings → assistance recorded → supported channel.
    assert.equal(evidence.evidenceChannel, "supported");
    // PF04: the lesson-shell skill code has no reviewed mapping onto the
    // plan's skill graph — kept as evidence, never counted for criteria.
    assert.equal(evidence.linkage?.linkStatus, "unverified");
    assert.deepEqual(evidence.linkage?.unverifiedReasons, ["no_reviewed_scoring_mapping"]);
    assert.equal(evidence.linkage?.supportRecord, "server_recorded");
  });

  it("replays idempotently when an outcome record already exists", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({
        captured,
        plan,
        outcomeRecordRows: [
          {
            id: "existing-1",
            sessionId: SESSION,
            completeness: "final",
            document: composeOutcomeRecord({ plan, sessionId: SESSION, observations: [], misconceptions: [], supportsUsed: [] }),
          },
        ],
      }),
      SERVICE_AUTH,
    );
    const res = await postOutcome(app, { observations: [] });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { created: boolean; replayed: boolean; outcomeRecordId: string };
    assert.equal(body.created, false);
    assert.equal(body.replayed, true);
    assert.equal(body.outcomeRecordId, "existing-1");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("a concurrent close winning the insert race is ENRICHED, not ignored (PF06)", async () => {
    // The idempotency pre-read saw NO record (race window), but the unique
    // partial index (migration 0280) arbitrates the insert: this write
    // lands nothing and the route defers to the surviving row instead of
    // committing a second record for the session.
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({
        captured,
        plan,
        receiptRows: [validReceiptRow()],
        outcomeRecordRows: [],
        outcomeInsertConflicts: true,
      }),
      SERVICE_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { created: boolean; enriched: boolean; outcomeRecordId: string };
    // The close's provisional record won the insert; the verified evidence
    // ENRICHES it in place instead of being silently dropped.
    assert.equal(body.created, false);
    assert.equal(body.enriched, true);
    assert.equal(body.outcomeRecordId, "winner-1");
    assert.equal(captured.outcomeRecordInserts.length, 1);
    assert.equal(captured.outcomeRecordInserts[0]!.completeness, "final");
    assert.equal(
      captured.auditInserts.filter((a) => a.eventType === "TUTOR_OUTCOME_RECORD_WRITTEN").length,
      1,
    );
  });
});

describe("POST /outcome — receipt segment binding and single-use (F13)", () => {
  it("422s a receipt replayed onto a segment other than the one it recorded", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const recorded = { ...validReceiptRow(), segmentId: segId(plan, "independent_practice") };
    const app = makeApp(makeFakeDb({ captured, plan, receiptRows: [recorded] }), SERVICE_AUTH);
    const res = await postOutcome(app, {
      observations: [
        {
          // Re-attributing the independent-practice verdict to the
          // transfer segment would fabricate transferDemonstrated.
          segmentId: segId(plan, "transfer"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "receipt_segment_mismatch");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("422s duplicate surface_submit receipt references within one request", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({ captured, plan, receiptRows: [validReceiptRow()] }),
      SERVICE_AUTH,
    );
    // One genuine correct receipt fanned out across three segments —
    // the single-answer criteriaMet inflation from the finding.
    const res = await postOutcome(app, {
      observations: [
        {
          segmentId: segId(plan, "independent_practice"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
        {
          segmentId: segId(plan, "application"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
        {
          segmentId: segId(plan, "transfer"),
          receipt: { kind: "surface_submit", receiptId: RECEIPT_1 },
        },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "duplicate_receipt_reference");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("422s duplicate lesson_shell_step receipt references within one request", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(makeFakeDb({ captured, plan }), SERVICE_AUTH);
    const shellRef = {
      kind: "lesson_shell_step",
      lessonSessionId: SHELL_SESSION,
      stepId: "step-3",
      clientEventId: "evt-9",
    };
    const res = await postOutcome(app, {
      observations: [
        { segmentId: segId(plan, "independent_practice"), receipt: shellRef },
        { segmentId: segId(plan, "transfer"), receipt: shellRef },
      ],
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "duplicate_receipt_reference");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("legitimate multi-segment observations with DISTINCT receipts pass, each bound to its own segment", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const independentSeg = segId(plan, "independent_practice");
    const transferSeg = segId(plan, "transfer");
    const receiptA = { ...validReceiptRow(), segmentId: independentSeg };
    const receiptB = {
      ...validReceiptRow(),
      id: RECEIPT_2,
      segmentId: transferSeg,
      surfaceId: "surf-2",
    };
    const app = makeApp(
      // One queue entry per resolution — the route resolves refs in order.
      makeFakeDb({ captured, plan, receiptQueues: [[receiptA], [receiptB]] }),
      SERVICE_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [
        { segmentId: independentSeg, receipt: { kind: "surface_submit", receiptId: RECEIPT_1 } },
        { segmentId: transferSeg, receipt: { kind: "surface_submit", receiptId: RECEIPT_2 } },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as { created: boolean }).created, true);
    assert.equal(captured.outcomeRecordInserts.length, 1);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    assert.equal(document.masteryEvidence.length, 1);
    assert.equal(document.masteryEvidence[0]!.segmentId, independentSeg);
    assert.ok(document.masteryEvidence[0]!.signalSources.includes(`receipt:${RECEIPT_1}`));
    // Transfer evidence carries no signalSources on the wire; it is
    // receipt-backed by construction (deterministic_scorer origin only).
    assert.equal(document.transferEvidence.length, 1);
    assert.equal(document.transferEvidence[0]!.segmentId, transferSeg);
    assert.equal(document.transferEvidence[0]!.result, "demonstrated");
  });
});

describe("POST /outcome — adult observations and misconception clamps (F13)", () => {
  it("accepts adult observations from a guardian; they never count as independent mastery", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(makeFakeDb({ captured, plan }), PARENT_AUTH);
    const res = await postOutcome(app, {
      observations: [],
      adultObservations: [
        { segmentId: segId(plan, "independent_practice"), result: "demonstrated" },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      created: boolean;
      masterySummary: { independentSuccesses: number; criteriaMet: boolean };
    };
    assert.equal(body.created, true);
    assert.equal(body.masterySummary.independentSuccesses, 0);
    assert.equal(body.masterySummary.criteriaMet, false);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    assert.equal(document.masteryEvidence[0]!.evidenceChannel, "supported");
    assert.ok(document.masteryEvidence[0]!.signalSources.includes("adult_observation"));
  });

  it("403s adultObservations from a non-adult (caregiver) caller", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({ captured, plan, grantRows: [{ relationship: "caregiver" }] }),
      CAREGIVER_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [],
      adultObservations: [
        { segmentId: segId(plan, "independent_practice"), result: "demonstrated" },
      ],
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "adult_observation_requires_adult");
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  it("clamps a client-confirmed misconception to suspected without adult/receipt backing", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(
      makeFakeDb({ captured, plan, grantRows: [{ relationship: "caregiver" }] }),
      CAREGIVER_AUTH,
    );
    const res = await postOutcome(app, {
      observations: [],
      misconceptions: [
        {
          misconceptionId: novaPedagogyPack.misconceptionTaxonomy[0]!.id,
          skillId: plan.objective.skillIds[0]!,
          status: "confirmed",
          confidence: 0.9,
        },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    assert.equal(document.misconceptionEvidence[0]!.status, "suspected");
  });

  it("keeps a guardian-confirmed misconception confirmed", async () => {
    const plan = makePlan();
    const captured: Captured = { outcomeRecordInserts: [], planUpdates: [], auditInserts: [] };
    const app = makeApp(makeFakeDb({ captured, plan }), PARENT_AUTH);
    const res = await postOutcome(app, {
      observations: [],
      misconceptions: [
        {
          misconceptionId: novaPedagogyPack.misconceptionTaxonomy[0]!.id,
          skillId: plan.objective.skillIds[0]!,
          status: "confirmed",
          confidence: 0.9,
        },
      ],
    });
    assert.equal(res.statusCode, 200, res.body);
    const document = captured.outcomeRecordInserts[0].document as TutorOutcomeRecordV1;
    assert.equal(document.misconceptionEvidence[0]!.status, "confirmed");
  });
});
