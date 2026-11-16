/**
 * Platform-promise follow-up (Oct 2026) — PF03/PF04/PF06 against REAL
 * Postgres through the MOUNTED routes (Q04, Q05, Q10, Q11, Q12). Synthetic
 * learners only. Skipped without DATABASE_URL (CI's DB-backed job
 * provides the migrated database; migration 0321 adds the constraints
 * these cases depend on).
 *
 *   Q11 — two concurrent first plan creations yield ONE canonical root;
 *         two concurrent revisions of one base yield one new version and
 *         a 409 (re-read), a retry replays, attribution is the caller's.
 *   Q12 — a plan whose pinned pack version is gone gets an explicit
 *         recovery; nothing is written under the old provenance.
 *   Q04 — evidence cannot move to a convenient segment: wrong lesson run,
 *         pre-session event, activity outside the segment, wrong content
 *         version and foreign learner are refused with typed codes; a
 *         linked lesson event and a legacy null-segment receipt resolve
 *         (the latter as UNVERIFIED evidence).
 *   Q05 — a receipt backs at most one outcome: duplicate in one request,
 *         replay of the same request, and the same lesson event presented
 *         by a second agent session on the same run.
 *   Q10 — close → outcome enriches the provisional record (history kept,
 *         review anchor kept); outcome → close keeps the final record;
 *         concurrent close + outcome converge on one final record; a
 *         failure inside the outcome transaction leaves no partial state.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

interface Harness {
  app: FastifyInstance;
  db: any;
  t: any;
  tenantId: string;
  learnerId: string;
  otherLearnerId: string;
  parentId: string;
  childUserId: string;
  auth: Record<string, unknown>;
  teardown: () => Promise<void>;
}

let h: Harness;

async function bootstrap(): Promise<Harness> {
  const t = await import("@aivo/db");
  const { registerLearningPlanRoutes } = await import("../src/routes/learningPlan.js");
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { db, teardown } = await t.provisionTestDatabase();
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `pf-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "PF Parent", role: "PARENT", email: `pf-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "PF Learner", role: "LEARNER", email: `pf-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "PF Learner" } as any).returning();
  const [otherChild] = await db.insert(t.users).values({ tenantId: tenant.id, name: "PF Other", role: "LEARNER", email: `pf-o-${stamp}@test.local` } as any).returning();
  const [other] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: otherChild.id, parentId: parent.id, name: "PF Other" } as any).returning();
  const harness: Harness = {
    app: Fastify({ logger: false }),
    db,
    t,
    tenantId: tenant.id,
    learnerId: learner.id,
    otherLearnerId: other.id,
    parentId: parent.id,
    childUserId: child.id,
    auth: {},
    teardown,
  };
  harness.auth = { sub: parent.id, role: "PARENT", tenantId: tenant.id };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = harness.auth;
  });
  registerLearningPlanRoutes(harness.app, db);
  registerAgentSessionRoutes(
    harness.app,
    db,
    {
      async callAiTurn() {
        throw new Error("no model in this suite");
      },
      async fetchBrainContext() {
        return { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" };
      },
      async getCurriculumFocus() {
        return null;
      },
      async resolveMemoryConsent() {
        return { allowed: false };
      },
    },
    { composeParentNote: async () => null },
  );
  await harness.app.ready();
  return harness;
}

before(async () => {
  if (SKIP) return;
  h = await bootstrap();
});
after(async () => {
  if (SKIP) return;
  await h.app.close();
  await h.teardown();
});

const asParent = () => {
  h.auth = { sub: h.parentId, role: "PARENT", tenantId: h.tenantId };
};
const asLearner = () => {
  h.auth = { sub: h.childUserId, role: "LEARNER", tenantId: h.tenantId };
};

async function call(method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await h.app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any };
}

/** A lesson run (lesson_sessions row) whose served lesson has the given steps. */
/** The skill learning-svc's planner bound for these synthetic lesson runs
 *  (a skill-graph id a reviewed Sage pack can teach end to end). */
const LESSON_TARGET_SKILL = "ccss-writing.K.W.1";

/**
 * A lesson run (lesson_sessions row) whose served lesson has the given
 * steps, plus learning-svc's persisted plan row for it — the server-held
 * objective an agent session over this run must plan against. Pass
 * `targetSkill: null` for a run with no plan row.
 */
async function lessonRun(
  steps: Array<{ id: string; stage: string; objectiveRole?: string; constructId?: string }>,
  skillCode: string,
  opts: { targetSkill?: string | null; learnerId?: string } = {},
) {
  const learnerId = opts.learnerId ?? h.learnerId;
  const [row] = await h.db
    .insert(h.t.lessonSessions)
    .values({
      tenantId: h.tenantId,
      learnerId,
      tutorSku: "AGENT_SAGE",
      subject: "ela",
      sessionData: { lessonShell: { lesson: { skillCode, steps } } },
    } as any)
    .returning();
  const targetSkill = opts.targetSkill === undefined ? LESSON_TARGET_SKILL : opts.targetSkill;
  if (targetSkill !== null) {
    await h.db.insert(h.t.adaptiveLessonPlans).values({
      tenantId: h.tenantId,
      learnerId,
      lessonSessionId: row.id,
      subjectId: "ela",
      tutorKey: "sage",
      plannerVersion: "adaptive-planner/2",
      targetStandard: { targetSkillId: targetSkill },
      accessPlan: {},
      scaffoldStart: 0,
      masteryEvidencePlan: [{ skillId: targetSkill }],
      instructionContract: { skills: { targetSkill: { id: targetSkill } } },
    } as any);
  }
  return row.id as string;
}

/** An agent session bound to a lesson run, started at `startedAt`. */
async function agentSession(lessonRunId: string | null, startedAt = new Date()) {
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const state = { ...initialAgentState({ tutorKey: "sage", negotiatedLevel: "STANDARD", deliveryLevel: "K", lessonRunId }), seq: 1 };
  const [row] = await h.db
    .insert(h.t.tutorSessions)
    .values({
      tenantId: h.tenantId,
      learnerId: h.learnerId,
      tutorSku: "AGENT_SAGE",
      tutorName: "Sage",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } },
      messages: [],
      agentState: state,
      startedAt,
    } as any)
    .returning();
  return row.id as string;
}

async function planFor(sessionId: string) {
  asParent();
  const res = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { gradeBand: "K" });
  assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 400));
  return res.body.plan as import("@aivo/aivo-intelligence-contracts").TutorLearningPlanV2;
}

async function lessonEvent(lessonSessionId: string, stepId: string, createdAt: Date, opts: { correct?: boolean; learnerId?: string; practice?: string } = {}) {
  const clientEventId = `k-${Math.random().toString(16).slice(2, 10)}:verdict`;
  const [row] = await h.db
    .insert(h.t.lessonShellEvents)
    .values({
      lessonSessionId,
      tenantId: h.tenantId,
      learnerId: opts.learnerId ?? h.learnerId,
      tutorSlug: "sage",
      eventType: opts.correct === false ? "answer_incorrect" : "answer_correct",
      stepId,
      clientEventId,
      payload: { verdict: { practice: opts.practice ?? null } },
      createdAt,
    } as any)
    .returning();
  return { id: row.id as string, clientEventId };
}

async function surfaceReceipt(sessionId: string, over: Record<string, unknown> = {}) {
  const [row] = await h.db
    .insert(h.t.tutorScoringReceipts)
    .values({
      tenantId: h.tenantId,
      learnerId: h.learnerId,
      sessionId,
      tutorKey: "sage",
      surfaceId: "x-surface",
      scoringMode: "exact",
      correct: true,
      score: 1,
      responseDigest: "a".repeat(64),
      ...over,
    } as any)
    .returning();
  return row.id as string;
}

const shellRef = (segmentId: string, lessonSessionId: string, stepId: string, clientEventId: string) => ({
  segmentId,
  receipt: { kind: "lesson_shell_step", lessonSessionId, stepId, clientEventId },
});

/* ------------------------------- Q11/Q12 ------------------------------ */

describe("Q11/Q12 — plan creation and replan are atomic; resume is version-pinned", { skip: SKIP }, () => {
  it("two concurrent first creations yield ONE canonical root", async () => {
    const sessionId = await agentSession(null);
    asParent();
    const [a, b] = await Promise.all([
      call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { gradeBand: "K" }),
      call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { gradeBand: "K" }),
    ]);
    assert.equal(a.status, 200, JSON.stringify(a.body).slice(0, 300));
    assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 300));
    assert.equal(a.body.plan.planId, b.body.plan.planId, "both callers see the same canonical plan");
    assert.deepEqual([a.body.created, b.body.created].sort(), [false, true]);
    const roots = await h.db
      .select()
      .from(h.t.tutorLearningPlans)
      .where(and(eq(h.t.tutorLearningPlans.sessionId, sessionId), eq(h.t.tutorLearningPlans.planVersion, 1)));
    assert.equal(roots.length, 1);
  });

  it("two concurrent revisions of one base: one new version, one 409; retries replay; actor is the verified caller", async () => {
    const sessionId = await agentSession(null);
    const plan = await planFor(sessionId);
    const concept = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    asLearner();
    const body = (requestId: string, reason: string) => ({ targetSegmentId: concept, reason, basePlanVersion: 1, requestId, requestedBy: "adult" });
    const [x, y] = await Promise.all([
      call("POST", `/api/tutor/agent/session/${sessionId}/replan`, body("race-a", "representation_ineffective")),
      call("POST", `/api/tutor/agent/session/${sessionId}/replan`, body("race-b", "frustration")),
    ]);
    const statuses = [x.status, y.status].sort();
    const winner = x.status === 200 && x.body.revision?.disposition !== "refused" ? x : y;
    assert.ok(
      statuses.join() === "200,409" || (statuses.join() === "200,200" && [x, y].some((r) => r.body.revision?.disposition === "refused")),
      `one wins, the other re-reads: ${x.status}/${y.status} ${JSON.stringify([x.body, y.body]).slice(0, 300)}`,
    );
    assert.equal(winner.body.revision.requestedBy, "learner", "a body 'adult' label never becomes identity");
    const rows = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
    assert.equal(rows.length, 2, "exactly one new version");
    assert.deepEqual(rows.map((r: any) => `${r.planVersion}:${r.status}`).sort(), ["1:superseded", "2:active"]);
    const v2 = rows.find((r: any) => r.planVersion === 2);
    assert.equal(v2.revision.cursorSegmentId, winner.body.revision.cursorSegmentId, "the authoritative cursor committed with the version");
    // A retry of the winner replays; reusing its key for other content is refused.
    const retry = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, body(winner.body.revision.requestId, winner === x ? "representation_ineffective" : "frustration"));
    assert.equal(retry.body.replayed, true);
    const misuse = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, body(winner.body.revision.requestId, "content_unavailable"));
    assert.equal(misuse.status, 409);
    assert.equal(misuse.body.code, "idempotency_key_conflict");
    const revisedAudit = await h.db.select().from(h.t.auditEvents);
    const mine = revisedAudit.filter((a: any) => a.eventType === "TUTOR_LEARNING_PLAN_REVISED" && JSON.stringify(a).includes(sessionId));
    assert.equal(mine.length, 1, "one revision audit, inside the version transaction");
  });

  it("Q12: a withdrawn pinned pack version gets an explicit recovery, never a substitute", async () => {
    const sessionId = await agentSession(null);
    const plan = await planFor(sessionId);
    const doc = { ...plan, provenance: { ...plan.provenance, contentPackRefs: [{ ...plan.provenance.contentPackRefs[0]!, version: "0.0.0-withdrawn" }] } };
    await h.db.update(h.t.tutorLearningPlans).set({ document: doc }).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
    asParent();
    const concept = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, { targetSegmentId: concept, reason: "representation_ineffective", basePlanVersion: 1, requestId: "q12" });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "pinned_content_unavailable");
    assert.equal(res.body.recovery.action, "compose_new_plan");
    const rows = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
    assert.equal(rows.length, 1);
  });
});

/* --------------------- agent plan ↔ lesson run objective ------------------- */

describe("Q13 — an agent session plans the lesson run's own objective", { skip: SKIP }, () => {
  it("binds the plan to the run's server-held target skill; a client objective is ignored", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }], "unmapped.code");
    const sessionId = await agentSession(run);
    asParent();
    const res = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, {
      gradeBand: "K",
      objectiveSkillIds: ["ccss-ela.K.RF.2"],
    });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    assert.deepEqual(res.body.plan.objective.skillIds, [LESSON_TARGET_SKILL]);
    for (const seg of res.body.plan.segments) {
      if (seg.objectiveRole === "target") assert.equal(seg.skillId, LESSON_TARGET_SKILL);
    }
    const audits = await h.db.select().from(h.t.auditEvents);
    const created = audits.find((a: any) => a.eventType === "TUTOR_LEARNING_PLAN_CREATED" && JSON.stringify(a).includes(sessionId));
    assert.ok(created, "plan creation audited");
    assert.match(JSON.stringify(created), /"objectiveSource":"lesson_run"/);
  });

  it("an objective outside the tutor's graphs, a run without a plan, or another learner's run binds NO plan", async () => {
    asParent();
    const cases: Array<[string, string]> = [
      [await lessonRun([], "x", { targetSkill: "aivo.sci.cells.parts-functions" }), "skill_not_in_tutor_graphs"],
      [await lessonRun([], "x", { targetSkill: null }), "no_lesson_plan"],
      [await lessonRun([], "x", { learnerId: h.otherLearnerId }), "lesson_run_not_found"],
    ];
    for (const [run, reason] of cases) {
      const sessionId = await agentSession(run);
      const res = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { gradeBand: "K" });
      assert.equal(res.status, 409, `${reason}: ${JSON.stringify(res.body).slice(0, 200)}`);
      assert.equal(res.body.code, "objective_unmapped");
      assert.equal(res.body.reason, reason);
      const rows = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
      assert.equal(rows.length, 0, `${reason}: no substitute plan`);
    }
  });
});

/* --------------------------------- Q04 -------------------------------- */

describe("Q04 — evidence cannot move to a convenient segment", { skip: SKIP }, () => {
  it("refuses wrong run, pre-session, wrong activity, wrong version and foreign receipts with typed codes", async () => {
    const started = new Date(Date.now() - 60_000);
    // Steps mirror the plan's stages so only the binding under test differs.
    const runA = await lessonRun([{ id: "s-practice", stage: "practice" }, { id: "s-show", stage: "show" }], "unmapped.code");
    const sessionId = await agentSession(runA, started);
    const plan = await planFor(sessionId);
    const independent = plan.segments.find((s) => s.phase === "independent_practice")!;
    const transfer = plan.segments.find((s) => s.phase === "transfer")!;
    const outcome = (observations: unknown[]) => call("POST", `/api/tutor/agent/session/${sessionId}/outcome`, { observations });
    asParent();

    // An older same-learner event from ANOTHER lesson run, nominated for transfer.
    const runOld = await lessonRun([{ id: "s-show", stage: "show" }], "unmapped.code");
    const old = await lessonEvent(runOld, "s-show", new Date(Date.now() - 86_400_000));
    let r = await outcome([shellRef(transfer.segmentId, runOld, "s-show", old.clientEventId)]);
    assert.equal(r.status, 422);
    assert.equal(r.body.code, "receipt_lesson_run_mismatch");

    // The right run, but recorded before this agent session began.
    const early = await lessonEvent(runA, "s-show", new Date(started.getTime() - 1_000));
    r = await outcome([shellRef(transfer.segmentId, runA, "s-show", early.clientEventId)]);
    assert.equal(r.body.code, "receipt_predates_session");

    // A practice-stage step nominated for the transfer ("show") segment.
    const practiceEvt = await lessonEvent(runA, "s-practice", new Date());
    r = await outcome([shellRef(transfer.segmentId, runA, "s-practice", practiceEvt.clientEventId)]);
    assert.equal(r.body.code, "receipt_stage_mismatch");

    // A surface receipt for an activity the transfer segment does not serve.
    const wrongActivity = await surfaceReceipt(sessionId, {
      segmentId: transfer.segmentId,
      activityId: independent.activityRefs[0],
      contentPackId: plan.provenance.contentPackRefs[0]!.packId,
      contentPackVersion: plan.provenance.contentPackRefs[0]!.version,
    });
    r = await outcome([{ segmentId: transfer.segmentId, receipt: { kind: "surface_submit", receiptId: wrongActivity } }]);
    assert.equal(r.body.code, "receipt_activity_not_in_segment");

    // The right activity from a different content version.
    const wrongVersion = await surfaceReceipt(sessionId, {
      segmentId: transfer.segmentId,
      activityId: transfer.activityRefs[0],
      contentPackId: plan.provenance.contentPackRefs[0]!.packId,
      contentPackVersion: "0.1.0-old",
    });
    r = await outcome([{ segmentId: transfer.segmentId, receipt: { kind: "surface_submit", receiptId: wrongVersion } }]);
    assert.equal(r.body.code, "receipt_content_version_mismatch");

    // Another learner's receipt never resolves.
    const foreign = await surfaceReceipt(sessionId, { learnerId: h.otherLearnerId });
    r = await outcome([{ segmentId: independent.segmentId, receipt: { kind: "surface_submit", receiptId: foreign } }]);
    assert.equal(r.status, 422);
    assert.equal(r.body.code, "unverified_observation");

    const rows = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(rows.length, 0, "no refused request persisted anything");

    // A linked lesson event and a legacy null-segment receipt both resolve —
    // the legacy one as UNVERIFIED evidence that no criterion counts.
    const linkedEvt = await lessonEvent(runA, "s-practice", new Date());
    const legacy = await surfaceReceipt(sessionId, { segmentId: null });
    r = await outcome([
      shellRef(independent.segmentId, runA, "s-practice", linkedEvt.clientEventId),
      { segmentId: independent.segmentId, receipt: { kind: "surface_submit", receiptId: legacy } },
    ]);
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 400));
    const reasons = r.body.unverifiedObservations.flatMap((u: any) => u.reasons);
    assert.ok(reasons.includes("legacy_receipt_without_segment"));
    assert.ok(reasons.includes("no_reviewed_scoring_mapping"), "lesson skill codes have no reviewed mapping to the plan's graph");
    assert.equal(r.body.masterySummary.criteriaMet, false);
  });
});

/* --------------------------------- Q05 -------------------------------- */

describe("Q05 — replays do not multiply learning", { skip: SKIP }, () => {
  it("one canonical effect per receipt across requests and sessions", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }], "unmapped.code");
    const sessionA = await agentSession(run, new Date(Date.now() - 60_000));
    const planA = await planFor(sessionA);
    const seg = planA.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const evt = await lessonEvent(run, "s1", new Date());
    asParent();
    const dup = await call("POST", `/api/tutor/agent/session/${sessionA}/outcome`, {
      observations: [shellRef(seg, run, "s1", evt.clientEventId), shellRef(seg, run, "s1", evt.clientEventId)],
    });
    assert.equal(dup.body.code, "duplicate_receipt_reference");

    const payload = { observations: [shellRef(seg, run, "s1", evt.clientEventId)] };
    const first = await call("POST", `/api/tutor/agent/session/${sessionA}/outcome`, payload);
    assert.equal(first.status, 200, JSON.stringify(first.body).slice(0, 300));
    const again = await call("POST", `/api/tutor/agent/session/${sessionA}/outcome`, payload);
    assert.equal(again.status, 200);
    assert.equal(again.body.replayed, true);
    assert.equal(again.body.outcomeRecordId, first.body.outcomeRecordId);

    // A SECOND agent session on the same lesson run presents the same event.
    const sessionB = await agentSession(run, new Date(Date.now() - 30_000));
    const planB = await planFor(sessionB);
    const segB = planB.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const stolen = await call("POST", `/api/tutor/agent/session/${sessionB}/outcome`, { observations: [shellRef(segB, run, "s1", evt.clientEventId)] });
    assert.equal(stolen.status, 409);
    assert.equal(stolen.body.code, "receipt_already_consumed");

    const claims = await h.db.select().from(h.t.tutorOutcomeReceiptClaims).where(eq(h.t.tutorOutcomeReceiptClaims.receiptKey, `lesson_shell_step:${evt.id}`));
    assert.equal(claims.length, 1);
    assert.equal(claims[0].outcomeRecordId, first.body.outcomeRecordId);
    const recordsB = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionB));
    assert.equal(recordsB.length, 0, "the refused write rolled back entirely");

    // New evidence after finalization is a correction, not a silent rewrite.
    const later = await lessonEvent(run, "s1", new Date());
    const late = await call("POST", `/api/tutor/agent/session/${sessionA}/outcome`, { observations: [shellRef(seg, run, "s1", later.clientEventId)] });
    assert.equal(late.status, 409);
    assert.equal(late.body.code, "outcome_already_final");
  });
});

/* --------------------------------- Q10 -------------------------------- */

describe("Q10 — close and outcome order do not lose evidence", { skip: SKIP }, () => {
  async function closeSession(sessionId: string) {
    asParent();
    return call("POST", `/api/tutor/agent/session/${sessionId}/close`, { reason: "player_done" });
  }

  it("close → outcome: the provisional record is enriched in place; history and review anchor kept", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }], "unmapped.code");
    const sessionId = await agentSession(run, new Date(Date.now() - 60_000));
    const plan = await planFor(sessionId);
    const closed = await closeSession(sessionId);
    assert.equal(closed.status, 200, JSON.stringify(closed.body).slice(0, 300));
    const [provisional] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(provisional.completeness, "provisional");
    const seg = plan.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const evt = await lessonEvent(run, "s1", new Date());
    const res = await call("POST", `/api/tutor/agent/session/${sessionId}/outcome`, { observations: [shellRef(seg, run, "s1", evt.clientEventId)] });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    assert.equal(res.body.enriched, true);
    const rows = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, provisional.id);
    assert.equal(rows[0].completeness, "final");
    assert.equal(rows[0].summaryRevision, 2);
    assert.equal(rows[0].priorDocuments.length, 1, "the provisional summary is history, not overwritten");
    assert.equal(new Date(rows[0].nextReviewAt).getTime(), new Date(provisional.nextReviewAt).getTime(), "review scheduling survives");
    assert.equal(rows[0].document.masteryEvidence.length, 1);
  });

  it("outcome → close: the final record stands; close adds nothing", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }], "unmapped.code");
    const sessionId = await agentSession(run, new Date(Date.now() - 60_000));
    const plan = await planFor(sessionId);
    const seg = plan.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const evt = await lessonEvent(run, "s1", new Date());
    asParent();
    const res = await call("POST", `/api/tutor/agent/session/${sessionId}/outcome`, { observations: [shellRef(seg, run, "s1", evt.clientEventId)] });
    assert.equal(res.body.created, true);
    const closed = await closeSession(sessionId);
    assert.equal(closed.status, 200);
    const rows = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].completeness, "final");
    assert.equal(rows[0].summaryRevision, 1);
  });

  it("concurrent close + outcome converge on one final record with the evidence", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }], "unmapped.code");
    const sessionId = await agentSession(run, new Date(Date.now() - 60_000));
    const plan = await planFor(sessionId);
    const seg = plan.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const evt = await lessonEvent(run, "s1", new Date());
    asParent();
    const [c, o] = await Promise.all([
      call("POST", `/api/tutor/agent/session/${sessionId}/close`, { reason: "player_done" }),
      call("POST", `/api/tutor/agent/session/${sessionId}/outcome`, { observations: [shellRef(seg, run, "s1", evt.clientEventId)] }),
    ]);
    assert.equal(c.status, 200);
    assert.equal(o.status, 200, JSON.stringify(o.body).slice(0, 300));
    const rows = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].completeness, "final");
    assert.equal(rows[0].document.masteryEvidence.length, 1, "the verified evidence is never lost to ordering");
    const claims = await h.db.select().from(h.t.tutorOutcomeReceiptClaims).where(eq(h.t.tutorOutcomeReceiptClaims.outcomeRecordId, rows[0].id));
    assert.equal(claims.length, 1);
  });

  it("a failure inside the outcome transaction leaves no partial state; the retry completes", async () => {
    const run = await lessonRun([{ id: "s1", stage: "practice" }, { id: "s2", stage: "practice" }], "unmapped.code");
    const sessionA = await agentSession(run, new Date(Date.now() - 60_000));
    const planA = await planFor(sessionA);
    const segA = planA.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    const claimed = await lessonEvent(run, "s1", new Date());
    asParent();
    assert.equal((await call("POST", `/api/tutor/agent/session/${sessionA}/outcome`, { observations: [shellRef(segA, run, "s1", claimed.clientEventId)] })).status, 200);

    const sessionB = await agentSession(run, new Date(Date.now() - 30_000));
    const planB = await planFor(sessionB);
    const segB = planB.segments.find((s) => s.phase === "independent_practice")!.segmentId;
    assert.equal((await closeSession(sessionB)).status, 200);
    const fresh = await lessonEvent(run, "s2", new Date());
    // The second receipt is already consumed → the whole enrichment rolls back.
    const failed = await call("POST", `/api/tutor/agent/session/${sessionB}/outcome`, {
      observations: [shellRef(segB, run, "s2", fresh.clientEventId), shellRef(segB, run, "s1", claimed.clientEventId)],
    });
    assert.equal(failed.status, 409);
    const [mid] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionB));
    assert.equal(mid.completeness, "provisional");
    assert.equal(mid.summaryRevision, 1);
    const orphan = await h.db.select().from(h.t.tutorOutcomeReceiptClaims).where(eq(h.t.tutorOutcomeReceiptClaims.receiptKey, `lesson_shell_step:${fresh.id}`));
    assert.equal(orphan.length, 0, "no claim survives a rolled-back write");
    const retry = await call("POST", `/api/tutor/agent/session/${sessionB}/outcome`, { observations: [shellRef(segB, run, "s2", fresh.clientEventId)] });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.enriched, true);
  });
});
