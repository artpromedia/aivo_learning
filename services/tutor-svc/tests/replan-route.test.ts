/**
 * R4 (Child-Profile Adaptive Teaching pack) — POST /replan is a versioned,
 * idempotent write:
 *   - a retry carrying the same requestId replays the committed revision;
 *   - the new version, the supersede and the audit commit in one transaction;
 *   - losing the (plan_id, plan_version) race is a 409 with the current
 *     version (re-read), never a 500 and never an overwrite;
 *   - a learner caller cannot claim requestedBy "adult";
 *   - a stale base is an honest refusal that names the current version.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { auditEvents, learners, tutorLearningPlans, tutorSessions } from "@aivo/db";
import type { TutorLearningPlanV2 } from "@aivo/aivo-intelligence-contracts";
import { registerLearningPlanRoutes } from "../src/routes/learningPlan.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { elaTutor } from "../src/modes/elaTutor.js";
import { getStarterContentPack } from "../src/content-packs/index.js";
import { withDraftSupplements } from "../src/content-packs/draft-supplements.js";
import { getSeededPack } from "@aivo/content-pack";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const PARENT = "44444444-4444-4444-8444-444444444444";
const LEARNER_USER = "66666666-6666-4666-8666-666666666666";
const NOW = () => new Date("2026-10-19T12:00:00Z");

// A REAL reviewed pack that can teach one objective through the whole loop
// (PF03): replan resolves the plan's pinned pack by exact id + version.
function makePlan(): TutorLearningPlanV2 {
  const state = buildAdaptiveStateV2({
    brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" }, mastery_levels: {} },
    functioningLevel: "STANDARD",
    def: elaTutor,
    aiPersonalizationConsent: false,
    now: NOW,
  });
  let n = 0;
  return composeLearningPlan({
    tutorKey: "sage",
    def: elaTutor,
    pedagogyPack: getPedagogyPack("sage")!,
    contentPack: getStarterContentPack("sage")!,
    adaptiveState: state,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    now: NOW,
    idFactory: () => `lp-${++n}`,
  });
}

// A Sage plan for K.W.3 at LOW_VERBAL that can only close its loop with the
// writing pack's draft (pending-review) transfer item, so it pins draft
// provenance.
// (LOW_VERBAL, not NON_VERBAL: the starter pack's NON_VERBAL variants are
// templates and are not served under D4; this test is about drafts.)
function makeDraftPlan(): TutorLearningPlanV2 {
  const { pack, draft } = withDraftSupplements(getSeededPack("writing-k-fall-2026")!, { serve: true });
  const state = buildAdaptiveStateV2({
    brainContext: { grade_band: "K", functioning_level_profile: { level: "LOW_VERBAL" }, mastery_levels: {} },
    functioningLevel: "LOW_VERBAL",
    def: elaTutor,
    aiPersonalizationConsent: false,
    now: NOW,
  });
  let n = 0;
  const plan = composeLearningPlan({
    tutorKey: "sage",
    def: elaTutor,
    pedagogyPack: getPedagogyPack("sage")!,
    contentPack: pack,
    adaptiveState: state,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    objectiveSkillIds: ["ccss-writing.K.W.3"],
    draftSupplement: draft,
    now: NOW,
    idFactory: () => `lp-draft-${++n}`,
  });
  assert.ok(plan.provenance.contentPackRefs[0]!.draftSupplement, "fixture must cite draft content");
  return plan;
}

async function withDraftPolicy<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const prior = process.env.AIVO_DRAFT_TUTOR_CONTENT;
  process.env.AIVO_DRAFT_TUTOR_CONTENT = value;
  try {
    return await fn();
  } finally {
    if (prior === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
    else process.env.AIVO_DRAFT_TUTOR_CONTENT = prior;
  }
}

function chain(get: () => unknown[]): any {
  const c: any = {
    where: () => c,
    orderBy: () => c,
    limit: () => c,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve(get()).then(res, rej),
  };
  return c;
}

interface Store {
  rows: Array<{ planId: string; planVersion: number; status: string; document: unknown; revision: unknown; sessionId: string }>;
  audits: unknown[];
  transactions: number;
  conflictOnInsert: boolean;
}

function fakeDb(plan: TutorLearningPlanV2, store: Store): any {
  store.rows.push({ planId: plan.planId, planVersion: plan.planVersion, status: "active", document: plan, revision: null, sessionId: SESSION });
  const session = { id: SESSION, tenantId: TENANT, learnerId: LEARNER, sessionType: "agent_lesson", completedAt: null, agentState: { tutorKey: "sage" } };
  const learnerRow = { id: LEARNER, tenantId: TENANT, parentId: PARENT, userId: LEARNER_USER, schoolId: null, districtId: null };
  let selectsOnPlans = 0;
  const db: any = {
    select() {
      return {
        from(table: unknown) {
          if (table === tutorSessions) return chain(() => [session]);
          if (table === learners) return chain(() => [learnerRow]);
          if (table === tutorLearningPlans) {
            // First plans SELECT with a requestId is the replay lookup; the
            // fake answers it by scanning stored revisions.
            selectsOnPlans++;
            return chain(() => {
              const latest = [...store.rows].sort((a, b) => b.planVersion - a.planVersion);
              return latest;
            });
          }
          return chain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: any) {
          if (table === tutorLearningPlans) {
            if (store.conflictOnInsert) {
              const err: any = new Error("duplicate key value violates unique constraint");
              err.code = "23505";
              return Promise.reject(err);
            }
            store.rows.push({ ...v, sessionId: SESSION });
          }
          if (table === auditEvents) store.audits.push(v);
          return Object.assign(Promise.resolve([v]), { returning: () => Promise.resolve([v]) });
        },
      };
    },
    update(table: unknown) {
      return {
        set: (values: any) => ({
          where: () => {
            // The CAS supersede: only the ACTIVE latest row transitions.
            const run = () => {
              if (table !== tutorLearningPlans) return [];
              const base = [...store.rows].sort((a, b) => b.planVersion - a.planVersion)[0];
              if (!base || base.status !== "active") return [];
              base.status = values.status ?? base.status;
              return [{ id: "plan-row" }];
            };
            return Object.assign(Promise.resolve(undefined), { returning: () => Promise.resolve(run()) });
          },
        }),
      };
    },
    transaction: async (fn: (tx: any) => Promise<unknown>) => {
      store.transactions++;
      return fn(db);
    },
    execute: withUnmanagedDiscovery(async () => [], "array"),
  };
  void selectsOnPlans;
  return db;
}

function app(db: any, auth: Record<string, unknown>): FastifyInstance {
  const a = Fastify({ logger: false });
  a.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerLearningPlanRoutes(a, db);
  return a;
}

const PARENT_AUTH = { sub: PARENT, role: "PARENT", tenantId: TENANT };
const LEARNER_AUTH = { sub: LEARNER_USER, role: "LEARNER", tenantId: TENANT };

const replan = (a: FastifyInstance, payload: Record<string, unknown>) =>
  a.inject({ method: "POST", url: `/api/tutor/agent/session/${SESSION}/replan`, payload });

describe("POST /replan — versioned, idempotent, conflict-safe (R4)", () => {
  it("commits in one transaction and replays the stored revision for a retried requestId", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const body = { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "help-1" };
    const first = await replan(a, body);
    assert.equal(first.statusCode, 200);
    const rev = first.json().revision;
    assert.notEqual(rev.disposition, "refused");
    assert.equal(rev.requestId, "help-1");
    assert.equal(rev.newPlanVersion, plan.planVersion + 1);
    assert.ok(store.transactions >= 1, "the version row commits inside a transaction");
    assert.equal(store.rows.length, 2, "exactly one new version row");
    const txAfterFirst = store.transactions;

    const retry = await replan(a, body);
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json().replayed, true);
    assert.deepEqual(retry.json().revision, rev);
    assert.equal(store.transactions, txAfterFirst, "a replay opens no transaction");
    assert.equal(store.rows.length, 2, "a replay writes nothing");
  });

  it("losing the version race is a 409 with the current version, not a 500", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: true };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "help-2" });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "plan_version_conflict");
    assert.equal(res.json().currentPlanVersion, plan.planVersion);
  });

  it("a stale base is an honest refusal naming the current version", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await replan(a, { targetSegmentId: target, reason: "prerequisite_gap", basePlanVersion: plan.planVersion + 5 });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().revision.disposition, "refused");
    assert.equal(res.json().currentPlanVersion, plan.planVersion);
    assert.equal(store.transactions, 0);
  });

  it("a learner caller cannot claim requestedBy adult", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), LEARNER_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestedBy: "adult", requestId: "help-3" });
    assert.equal(res.statusCode, 200);
    // PF06: attribution is derived from the verified caller, not the body.
    assert.equal(res.json().revision.requestedBy, "learner");
    const audit = store.audits.find((x: any) => x.eventType === "TUTOR_LEARNING_PLAN_REVISED") as any;
    assert.ok(audit, "revision audited");
    const details = audit.details ?? audit.payload ?? audit.metadata;
    assert.equal(details.requestedBy, "learner");
    assert.equal(details.actor.role, "LEARNER");
  });

  it("PF06: the same requestId with different request content is a 409, never a replay", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const first = await replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "help-9" });
    assert.equal(first.statusCode, 200);
    const reused = await replan(a, { targetSegmentId: target, reason: "frustration", basePlanVersion: plan.planVersion, requestId: "help-9" });
    assert.equal(reused.statusCode, 409);
    assert.equal(reused.json().code, "idempotency_key_conflict");
  });

  it("PF03/Q12: a plan whose pinned content version is gone gets an explicit recovery, never a substitute", async () => {
    const plan = makePlan();
    plan.provenance.contentPackRefs[0]!.version = "0.0.1-withdrawn";
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "help-10" });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "pinned_content_unavailable");
    assert.equal(res.json().recovery.action, "compose_new_plan");
    assert.equal(store.rows.length, 1, "nothing written under the old provenance");
  });

  it("drafts: a plan pinned to a draft supplement replans on exactly that supplement while drafts are allowed", async () => {
    const plan = makeDraftPlan();
    const pinned = plan.provenance.contentPackRefs[0]!.draftSupplement!;
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await withDraftPolicy("allow", () =>
      replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "draft-1" }),
    );
    assert.equal(res.statusCode, 200);
    assert.notEqual(res.json().code, "pinned_content_unavailable");
    const latest = [...store.rows].sort((x, y) => y.planVersion - x.planVersion)[0]!;
    const doc = latest.document as TutorLearningPlanV2;
    assert.deepEqual(doc.provenance.contentPackRefs[0]!.draftSupplement, pinned, "the draft pin survives the revision");
  });

  it("drafts: when the policy now denies drafts, a draft-pinned plan gets explicit recovery — never a silent drop", async () => {
    const plan = makeDraftPlan();
    const pinned = plan.provenance.contentPackRefs[0]!.draftSupplement!;
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const target = plan.segments.find((s) => s.phase === "concept")!.segmentId;
    const res = await withDraftPolicy("deny", () =>
      replan(a, { targetSegmentId: target, reason: "representation_ineffective", basePlanVersion: plan.planVersion, requestId: "draft-2" }),
    );
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "pinned_content_unavailable");
    assert.equal(res.json().pinnedDraftSupplement, pinned.digest);
    assert.equal(store.rows.length, 1, "nothing written under the old provenance");
  });

  it("refuses a malformed requestId before reading anything", async () => {
    const plan = makePlan();
    const store: Store = { rows: [], audits: [], transactions: 0, conflictOnInsert: false };
    const a = app(fakeDb(plan, store), PARENT_AUTH);
    const res = await replan(a, { targetSegmentId: "x", reason: "prerequisite_gap", basePlanVersion: 1, requestId: "bad key with spaces" });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().code, "invalid_request_id");
  });
});
