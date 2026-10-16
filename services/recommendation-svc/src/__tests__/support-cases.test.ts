/**
 * F5 — human case resolution: acceptance cases F5-B1 … F5-B7 over the
 * in-memory store with an INJECTED learner-access resolver (the only way
 * a human gets read/write on a case; assignment grants nothing).
 *
 * Contract: docs/product-success/feature-contracts.md#f5.
 */
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import type { LearnerAccessDecision, LearnerAccessInput, LearnerRelationship } from "@aivo/db";
import { registerSupportCaseRoutes } from "../routes/support-cases.js";
import { InMemorySupportCaseStore } from "../services/support-cases/store.js";
import { InMemoryRecommendationStore } from "../services/recommendation-store.js";
import type { ProfileRecommendation } from "../services/types.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const LEARNER_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LEARNER_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const SPED_LEAD = "user-sped-lead";
const TEACHER = "user-teacher";
const PARENT_1 = "user-parent-1";
const PARENT_2 = "user-parent-2";
const STRANGER = "user-teacher-no-link";
const BACKUP = "user-teacher-backup";
const LEARNER_USER = "user-learner";

const H = 3_600_000;

/** Relationship ledger the injected resolver reads — flipped by tests (revocation). */
type Ledger = Map<string, Map<string, LearnerRelationship[]>>;

function baseLedger(): Ledger {
  return new Map([
    [SPED_LEAD, new Map([[LEARNER_1, ["sped_lead"]], [LEARNER_2, ["sped_lead"]]])],
    [TEACHER, new Map([[LEARNER_1, ["teacher"]]])],
    [BACKUP, new Map([[LEARNER_1, ["teacher"]]])],
    [PARENT_1, new Map([[LEARNER_1, ["guardian"]]])],
    [PARENT_2, new Map([[LEARNER_2, ["guardian"]]])],
    [LEARNER_USER, new Map([[LEARNER_1, ["self"]]])],
  ]);
}

function makeResolver(ledger: Ledger) {
  return async (input: LearnerAccessInput): Promise<LearnerAccessDecision> => {
    if (input.learnerId !== LEARNER_1 && input.learnerId !== LEARNER_2) {
      return { allow: false, relationships: [], reason: "learner_not_found" };
    }
    if (input.actorTenantId !== TENANT) return { allow: false, relationships: [], reason: "cross_tenant_denied" };
    const rels = ledger.get(input.actorId)?.get(input.learnerId) ?? [];
    if (input.actorRole === "district_admin") {
      if (!input.supportReason) return { allow: false, relationships: [], reason: "admin_requires_reason" };
      return { allow: true, relationship: "district_admin", relationships: ["district_admin"], reason: "granted" };
    }
    if (rels.length === 0) return { allow: false, relationships: [], reason: "no_active_relationship" };
    return { allow: true, relationship: rels[0], relationships: rels, reason: "granted" };
  };
}

function svc(service = "learning-svc"): Record<string, string> {
  return { "x-service-token": "unit-test-token", "x-internal-service": service, "x-aivo-audience": "recommendation-svc" };
}

function human(role: string, actorId: string, tenantId = TENANT): Record<string, string> {
  return { "x-actor-id": actorId, "x-actor-role": role, "x-tenant-id": tenantId };
}

function appliedRecommendation(id: string): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id,
    learnerId: LEARNER_1,
    tenantId: TENANT,
    type: "accommodation_add",
    title: "Read aloud",
    parentSummary: "p",
    currentValue: null,
    proposedValue: "read_aloud",
    confidence: 0.8,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
    status: "APPLIED",
    appliedReceipt: { appliedAt: now, profileVersion: 2 } as never,
    createdAt: now,
    updatedAt: now,
  } as ProfileRecommendation;
}

interface Harness {
  app: FastifyInstance;
  store: InMemorySupportCaseStore;
  ledger: Ledger;
  recs: InMemoryRecommendationStore;
}

async function harness(): Promise<Harness> {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req, reply) => {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "recommendation-svc" });
    if (resolved.kind === "invalid") return reply.code(401).send({ error: "Invalid service credential" });
    if (resolved.kind === "service") {
      req.enterpriseContext = { requestId: "t", actorId: resolved.identity.actorId, actorRole: "service", serviceName: resolved.identity.serviceName } as never;
      return;
    }
    const actorId = req.headers["x-actor-id"];
    const actorRole = req.headers["x-actor-role"];
    const tenantId = req.headers["x-tenant-id"];
    if (typeof actorId === "string" && typeof actorRole === "string" && typeof tenantId === "string") {
      req.enterpriseContext = { requestId: "t", actorId, actorRole, tenant: { tenantId, role: actorRole } } as never;
    }
  });
  const store = new InMemorySupportCaseStore();
  const ledger = baseLedger();
  const recs = new InMemoryRecommendationStore();
  registerSupportCaseRoutes(app, { store, resolveAccess: makeResolver(ledger), recommendationStore: recs });
  await app.ready();
  return { app, store, ledger, recs };
}

function signalBody(findingId: string, overrides: Record<string, unknown> = {}) {
  return {
    tenantId: TENANT,
    learnerId: LEARNER_1,
    category: "instructional_plateau",
    subjectKey: "math",
    skillId: "ccss-math.4.nbt.b.4",
    evidence: { findingIds: [findingId], observationIds: [], recommendationIds: [] },
    ...overrides,
  };
}

async function openCase(h: Harness, findingId = randomUUID(), overrides: Record<string, unknown> = {}) {
  const res = await h.app.inject({ method: "POST", url: "/api/support-cases/signals", headers: svc(), payload: signalBody(findingId, overrides) });
  expect(res.statusCode).toBe(201);
  return res.json().case as { id: string; version: number; status: string };
}

async function assignTo(h: Harness, id: string, version: number, ownerUserId = TEACHER, ownerRole = "teacher", extra: Record<string, unknown> = {}) {
  return h.app.inject({ method: "POST", url: `/api/support-cases/${id}/assign`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: version, ownerUserId, ownerRole, ...extra } });
}

async function sweep(h: Harness, now: Date) {
  const res = await h.app.inject({ method: "POST", url: "/api/support-cases/internal/sweep", headers: svc("recommendation-svc"), payload: { now: now.toISOString() } });
  expect(res.statusCode).toBe(200);
  return res.json() as { escalated: number; reviewerUnavailable: number; outcomeChecksDue: number; reassigned: number };
}

describe("F5 — human case resolution (in-memory store, injected resolver)", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  let h: Harness;
  beforeEach(async () => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
    h = await harness();
  });
  afterEach(async () => {
    await h.app.close();
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("F5-B1 persistent plateau → one case; repeated signals merge; assign → acknowledge → action → outcome → resolve → close", async () => {
    const f1 = randomUUID();
    const first = await h.app.inject({ method: "POST", url: "/api/support-cases/signals", headers: svc(), payload: signalBody(f1) });
    expect(first.statusCode).toBe(201);
    expect(first.json().created).toBe(true);
    expect(first.json().source).toEqual({ service: "recommendation-svc", contract: "product-success/v1" });
    const caseId = first.json().case.id as string;

    // Repeated signals (same learner/category/subject/skill) MERGE — never a sibling.
    for (const fid of [randomUUID(), randomUUID()]) {
      const again = await h.app.inject({ method: "POST", url: "/api/support-cases/signals", headers: svc("recommendation-svc"), payload: signalBody(fid) });
      expect(again.statusCode).toBe(200);
      expect(again.json().merged).toBe(true);
      expect(again.json().case.id).toBe(caseId);
    }
    const merged = await h.store.getCase(caseId);
    expect(merged?.signalCount).toBe(3);
    expect(merged?.evidenceRefs.findingIds).toHaveLength(3);
    expect((await h.store.listCases({ tenantId: TENANT })).length).toBe(1);
    // One notification on create; none per attempt.
    expect(h.store.notificationTasks).toHaveLength(1);
    expect(h.store.notificationTasks[0].audienceRole).toBe("sped_lead");
    expect(h.store.notificationTasks[0].dedupeKey).toBe(`case:${caseId}:opened:sped_lead`);

    // Assign (SPED lead) → assigned; assignee holds a real teacher relationship.
    const assigned = await assignTo(h, caseId, merged!.version);
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().case.status).toBe("assigned");
    expect(assigned.json().case.ownerUserId).toBe(TEACHER);
    expect(assigned.json().case.reviewDeadlineAt).toBeTruthy();

    // Acknowledge (owner) → acknowledged; acknowledging is NOT resolution.
    const ack = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/acknowledge`, headers: human("teacher", TEACHER), payload: { expectedVersion: assigned.json().case.version, nextAction: "adjust_scaffolding", nextActionDueAt: new Date(Date.now() + 48 * H).toISOString() } });
    expect(ack.statusCode).toBe(200);
    expect(ack.json().case.status).toBe("acknowledged");
    expect(ack.json().case.resolvedAt).toBeNull();

    // Action with a REAL applied-recommendation receipt → awaiting_outcome.
    const recId = randomUUID();
    await h.recs.create(appliedRecommendation(recId));
    const action = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/actions`, headers: human("teacher", TEACHER), payload: { expectedVersion: ack.json().case.version, kind: "recommendation_applied", receipt: { recommendationId: recId, appliedReceipt: { profileVersion: 2 } }, appliedAt: new Date().toISOString() } });
    expect(action.statusCode).toBe(201);
    expect(action.json().case.status).toBe("awaiting_outcome");
    const actionId = action.json().action.id as string;
    let version = action.json().case.version as number;

    // Closing "with evidence" before the outcome check → 409 with the unmet list.
    const early = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/close`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, reason: "resolved_with_evidence" } });
    expect(early.statusCode).toBe(409);
    expect(early.json().error.code).toBe("CLOSURE_CRITERIA_UNMET");
    expect(early.json().error.fields).toEqual([{ field: "closureCriteria", code: "outcome_check" }]);
    // …and resolve is refused the same way.
    const earlyResolve = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/resolve`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, reason: "looks better" } });
    expect(earlyResolve.statusCode).toBe(409);
    expect(earlyResolve.json().error.code).toBe("CLOSURE_CRITERIA_UNMET");

    // Outcome check (owner) → still awaiting_outcome; resolve → resolved; close → closed.
    const outcome = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/actions/${actionId}/outcome`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, observedAt: new Date().toISOString(), evidenceIds: [randomUUID()], verdict: "improved" } });
    expect(outcome.statusCode).toBe(200);
    expect(outcome.json().case.status).toBe("awaiting_outcome");
    expect(outcome.json().action.outcome.verdict).toBe("improved");
    version = outcome.json().case.version;

    const resolved = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/resolve`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, reason: "scaffolding applied; mastery recovering", evidenceIds: [f1] } });
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json().case.status).toBe("resolved");
    version = resolved.json().case.version;

    const closed = await h.app.inject({ method: "POST", url: `/api/support-cases/${caseId}/close`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, reason: "resolved_with_evidence" } });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().case.status).toBe("closed");
    expect(closed.json().case.closureReason).toBe("resolved_with_evidence");
    expect(closed.json().case.closedBy).toBe(TEACHER);

    // Append-only trail, one row per transition.
    const events = (await h.store.listEvents(caseId)).map((e) => e.kind);
    expect(events).toEqual(["created", "signal_merged", "signal_merged", "assigned", "deadline_set", "acknowledged", "action_recorded", "outcome_recorded", "resolved", "closed"]);
  });

  it("F5-B2 refusals: learner 403; parent of another learner 403; no-access assignee 409; assignment grants no read", async () => {
    const c = await openCase(h);

    const asLearner = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("learner", LEARNER_USER) });
    expect(asLearner.statusCode).toBe(403);

    const otherParent = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("parent", PARENT_2) });
    expect(otherParent.statusCode).toBe(403);

    const foreignTenant = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("school_admin", "user-foreign", OTHER_TENANT) });
    expect(foreignTenant.statusCode, "a foreign operator never learns the case exists").toBe(404);

    // A parent of a DIFFERENT learner cannot act either.
    const parentAssign = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/assign`, headers: human("parent", PARENT_1), payload: { expectedVersion: c.version, ownerUserId: TEACHER, ownerRole: "teacher" } });
    expect(parentAssign.statusCode).toBe(403);

    // Assignment to a user with no relationship/admin scope → 409.
    const noAccess = await assignTo(h, c.id, c.version, STRANGER, "teacher");
    expect(noAccess.statusCode).toBe(409);
    expect(noAccess.json().error.code).toBe("ASSIGNEE_HAS_NO_ACCESS");
    expect((await h.store.getCase(c.id))?.status).toBe("open");

    // Assignment grants no read: assign the teacher, revoke their relationship,
    // and the "owner" is refused like anyone else.
    const assigned = await assignTo(h, c.id, c.version);
    expect(assigned.statusCode).toBe(200);
    h.ledger.get(TEACHER)!.delete(LEARNER_1);
    const ownerRead = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("teacher", TEACHER) });
    expect(ownerRead.statusCode).toBe(403);
    // The stranger never gets in through the ownership column either.
    await h.store.updateCase(c.id, assigned.json().case.version, { ownerUserId: STRANGER }, new Date());
    const strangerRead = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("teacher", STRANGER) });
    expect(strangerRead.statusCode).toBe(403);

    // A relationship holder reads a projection (counts, no ids, no narrative) and may record a receipt…
    const parentRead = await h.app.inject({ method: "GET", url: `/api/support-cases/${c.id}`, headers: human("parent", PARENT_1) });
    expect(parentRead.statusCode).toBe(200);
    expect(parentRead.json().case.evidenceRefs).toEqual({ findingCount: 1, observationCount: 0, recommendationCount: 0 });
    expect(parentRead.json().case.ownerUserId).toBeUndefined();
    expect(parentRead.json().case.nextAction).toBeUndefined();
    expect(parentRead.json().events[0]).not.toHaveProperty("detail");
    // …but without a real receipt it is 400 RECEIPT_REQUIRED.
    const v = (await h.store.getCase(c.id))!.version;
    const noReceipt = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/actions`, headers: human("parent", PARENT_1), payload: { expectedVersion: v, kind: "human_session", receipt: { note: "we talked" } } });
    expect(noReceipt.statusCode).toBe(400);
    expect(noReceipt.json().error.code).toBe("RECEIPT_REQUIRED");
    const unknownRec = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/actions`, headers: human("parent", PARENT_1), payload: { expectedVersion: v, kind: "recommendation_applied", receipt: { recommendationId: randomUUID() } } });
    expect(unknownRec.statusCode).toBe(400);
    expect(unknownRec.json().error.code).toBe("RECEIPT_REQUIRED");
    const withReceipt = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/actions`, headers: human("parent", PARENT_1), payload: { expectedVersion: v, kind: "human_session", receipt: { sessionRef: `session:${randomUUID()}` } } });
    expect(withReceipt.statusCode).toBe(201);
    // A parent never acknowledges, resolves or assigns.
    const parentResolve = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/resolve`, headers: human("parent", PARENT_1), payload: { expectedVersion: withReceipt.json().case.version, reason: "x" } });
    expect(parentResolve.statusCode).toBe(403);
    // Parents do not list.
    const parentList = await h.app.inject({ method: "GET", url: `/api/support-cases?tenantId=${TENANT}`, headers: human("parent", PARENT_1) });
    expect(parentList.statusCode).toBe(200);
    expect(parentList.json().cases).toEqual([]);
    const leadList = await h.app.inject({ method: "GET", url: `/api/support-cases?tenantId=${TENANT}`, headers: human("sped_lead", SPED_LEAD) });
    expect(leadList.json().cases).toHaveLength(1);
  });

  it("F5-B3 revoked permission mid-case: owner actions 403 and the sweep reassigns/escalates", async () => {
    const c = await openCase(h);
    const assigned = await assignTo(h, c.id, c.version);
    expect(assigned.statusCode).toBe(200);
    const version = assigned.json().case.version as number;

    // Relationship removed (the resolver flips) → the owner can no longer act.
    h.ledger.get(TEACHER)!.delete(LEARNER_1);
    const ack = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/acknowledge`, headers: human("teacher", TEACHER), payload: { expectedVersion: version, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    expect(ack.statusCode).toBe(403);

    // Sweep (deadline not yet passed): the revoked owner is removed and the
    // case steps up the route — never silently left with a powerless owner.
    const r1 = await sweep(h, new Date());
    expect(r1).toMatchObject({ escalated: 1, reassigned: 0, reviewerUnavailable: 0 });
    const after = await h.store.getCase(c.id);
    expect(after?.status).toBe("escalated");
    expect(after?.ownerUserId).toBeNull();
    expect(after?.escalationLevel).toBe(1);
    expect(h.store.notificationTasks.map((n) => n.dedupeKey)).toContain(`case:${c.id}:escalated:1`);
    const kinds = (await h.store.listEvents(c.id)).map((e) => e.kind);
    expect(kinds).toContain("escalated");

    // Leave with a backup who ALREADY holds access → reassigned, not escalated.
    const c2 = await openCase(h, randomUUID(), { skillId: "skill-two" });
    h.ledger.get(TEACHER)!.set(LEARNER_1, ["teacher"]);
    const a2 = await assignTo(h, c2.id, c2.version);
    expect(a2.statusCode).toBe(200);
    const leave = await h.app.inject({ method: "PUT", url: `/api/support-cases/reviewers/${TEACHER}/availability`, headers: human("teacher", TEACHER), payload: { status: "on_leave", backupUserId: BACKUP } });
    expect(leave.statusCode).toBe(200);
    const r2 = await sweep(h, new Date());
    expect(r2.reassigned).toBe(1);
    const c2after = await h.store.getCase(c2.id);
    expect(c2after?.ownerUserId).toBe(BACKUP);
    expect(c2after?.status).toBe("assigned");
    // A backup WITHOUT access is never used: the stranger as backup → escalation instead.
    const c3 = await openCase(h, randomUUID(), { skillId: "skill-three" });
    await h.store.upsertAvailability({ tenantId: TENANT, userId: BACKUP, status: "on_leave", from: null, until: null, backupUserId: STRANGER, note: null, updatedBy: BACKUP }, new Date());
    const a3 = await assignTo(h, c3.id, c3.version, BACKUP, "teacher");
    expect(a3.statusCode).toBe(200);
    const r3 = await sweep(h, new Date());
    expect(r3.reassigned).toBe(0);
    expect((await h.store.getCase(c3.id))?.status).toBe("escalated");
    expect((await h.store.getCase(c3.id))?.ownerUserId).toBeNull();
  });

  it("F5-B4 no qualified reviewer: route exhausted ⇒ reviewer_unavailable + safePolicyApplied, nobody invented", async () => {
    const c = await openCase(h);
    // A tenant whose route is exhausted at level 1.
    const assigned = await assignTo(h, c.id, c.version, TEACHER, "teacher", { escalationRoute: [] });
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().case.escalationRoute).toEqual([]);

    // Nobody acknowledges; the deadline (72h) passes.
    const later = new Date(Date.now() + 100 * H);
    const r = await sweep(h, later);
    expect(r).toMatchObject({ escalated: 0, reviewerUnavailable: 1 });
    const after = await h.store.getCase(c.id);
    expect(after?.status).toBe("reviewer_unavailable");
    expect(after?.ownerUserId).toBeNull();
    expect(after?.safePolicyApplied).toMatchObject({ policy: "authored_only+safe_unknown", reason: "no_qualified_reviewer:acknowledgement_overdue" });
    expect(typeof after?.safePolicyApplied?.appliedAt).toBe("string");
    const kinds = (await h.store.listEvents(c.id)).map((e) => e.kind);
    expect(kinds.slice(-2)).toEqual(["reviewer_unavailable", "safe_policy_applied"]);
    // No notification to an invented reviewer; the create notification is the only one.
    expect(h.store.notificationTasks.filter((n) => n.kind !== "support_case_opened")).toHaveLength(0);

    // A later sweep changes nothing (no reviewer is conjured, no second event).
    const r2 = await sweep(h, new Date(later.getTime() + 100 * H));
    expect(r2).toMatchObject({ escalated: 0, reviewerUnavailable: 0 });
    expect((await h.store.listEvents(c.id)).filter((e) => e.kind === "reviewer_unavailable")).toHaveLength(1);

    // The full default route also ends there: open → L1 → L2 → L3 → reviewer_unavailable.
    const d = await openCase(h, randomUUID(), { skillId: "route-walk" });
    let t = Date.now();
    const seen: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      t += 100 * H;
      await sweep(h, new Date(t));
      seen.push((await h.store.getCase(d.id))!.status);
    }
    expect(seen).toEqual(["escalated", "escalated", "escalated", "reviewer_unavailable"]);
    expect((await h.store.getCase(d.id))?.escalationLevel).toBe(3);
    expect(h.store.notificationTasks.filter((n) => n.dedupeKey.startsWith(`case:${d.id}:escalated:`)).map((n) => n.audienceRole)).toEqual(["sped_lead", "school_admin", "district_admin"]);
  });

  it("F5-B5 sweep idempotency/restart: running twice escalates once; notification tasks dedupe", async () => {
    const c = await openCase(h);
    const later = new Date(Date.now() + 100 * H);
    const r1 = await sweep(h, later);
    const r2 = await sweep(h, later);
    expect(r1.escalated).toBe(1);
    expect(r2.escalated).toBe(0);
    const after = await h.store.getCase(c.id);
    expect(after?.status).toBe("escalated");
    expect(after?.escalationLevel).toBe(1);
    expect((await h.store.listEvents(c.id)).filter((e) => e.kind === "escalated")).toHaveLength(1);
    expect(h.store.notificationTasks.filter((n) => n.dedupeKey === `case:${c.id}:escalated:1`)).toHaveLength(1);

    // Outcome-check reminders are filed once per owner, however often the sweep runs.
    const assigned = await assignTo(h, c.id, after!.version);
    expect(assigned.statusCode).toBe(200);
    const ack = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/acknowledge`, headers: human("teacher", TEACHER), payload: { expectedVersion: assigned.json().case.version, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    const act = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/actions`, headers: human("teacher", TEACHER), payload: { expectedVersion: ack.json().case.version, kind: "instructional_adjustment", receipt: { requestId: `req:${randomUUID()}` }, outcomeCheckDueAt: new Date(Date.now() + 24 * H).toISOString() } });
    expect(act.statusCode).toBe(201);
    const dueTime = new Date(Date.now() + 48 * H);
    const r3 = await sweep(h, dueTime);
    const r4 = await sweep(h, dueTime);
    expect(r3.outcomeChecksDue).toBe(1);
    expect(r4.outcomeChecksDue).toBe(0);
    expect(h.store.notificationTasks.filter((n) => n.kind === "support_case_outcome_check_due")).toHaveLength(1);
    expect(h.store.notificationTasks.find((n) => n.kind === "support_case_outcome_check_due")?.audienceUserId).toBe(TEACHER);
  });

  it("F5-B6 stale expectedVersion ⇒ 409 STALE_VERSION; illegal transition ⇒ 409 ILLEGAL_TRANSITION", async () => {
    const c = await openCase(h);
    const stale = await assignTo(h, c.id, c.version + 7);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("STALE_VERSION");
    expect(stale.json().error.retryable).toBe(true);
    const missing = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/assign`, headers: human("sped_lead", SPED_LEAD), payload: { ownerUserId: TEACHER, ownerRole: "teacher" } });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe("VALIDATION_FAILED");

    // Concurrent assigns: exactly one wins, the other is a typed 409.
    const [a, b] = await Promise.all([assignTo(h, c.id, c.version), assignTo(h, c.id, c.version, SPED_LEAD, "sped_lead")]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);

    // open → acknowledged is not a pinned transition (a case cannot be acknowledged before assignment).
    const fresh = await openCase(h, randomUUID(), { skillId: "b6" });
    // (owner column set directly: the status is still `open`, so the move is illegal regardless of who asks)
    await h.store.updateCase(fresh.id, fresh.version, { ownerUserId: TEACHER, ownerRole: "teacher" }, new Date());
    const illegal = await h.app.inject({ method: "POST", url: `/api/support-cases/${fresh.id}/acknowledge`, headers: human("teacher", TEACHER), payload: { expectedVersion: fresh.version + 1, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    expect(illegal.statusCode).toBe(409);
    expect(illegal.json().error.code).toBe("ILLEGAL_TRANSITION");
    // resolve from assigned is equally illegal (resolution needs the full path).
    const owned = await h.store.getCase(c.id);
    const resolveEarly = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/resolve`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: owned!.version, reason: "x" } });
    expect(resolveEarly.statusCode).toBe(409);
    expect(resolveEarly.json().error.code).toBe("ILLEGAL_TRANSITION");
    // Reopen on a case that is not closed is illegal too.
    const reopenOpen = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/reopen`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: owned!.version, reason: "x" } });
    expect(reopenOpen.statusCode).toBe(409);
    expect(reopenOpen.json().error.code).toBe("ILLEGAL_TRANSITION");
  });

  it("F5-B7 reopen only on materially new evidence; acknowledgement / notification delivery never resolve", async () => {
    const f1 = randomUUID();
    const c = await openCase(h, f1);
    // Administrative close by the SPED lead (learner_left).
    const closed = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/close`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: c.version, reason: "learner_left" } });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().case.status).toBe("closed");

    // Same evidence again → nothing recorded, no reopen, no notification.
    const notificationsBefore = h.store.notificationTasks.length;
    const same = await h.app.inject({ method: "POST", url: "/api/support-cases/signals", headers: svc(), payload: signalBody(f1) });
    expect(same.statusCode).toBe(200);
    expect(same.json()).toMatchObject({ created: false, merged: false, ignored: true, reason: "no_new_evidence" });
    expect((await h.store.getCase(c.id))?.status).toBe("closed");
    expect((await h.store.listEvents(c.id)).map((e) => e.kind)).toEqual(["created", "closed"]);
    expect(h.store.notificationTasks).toHaveLength(notificationsBefore);
    expect((await h.store.listCases({ tenantId: TENANT })).length).toBe(1);

    // A finding the case has never weighed → reopened (closed → open, reopen_count+1), same case, no sibling.
    const f2 = randomUUID();
    const fresh = await h.app.inject({ method: "POST", url: "/api/support-cases/signals", headers: svc(), payload: signalBody(f2) });
    expect(fresh.statusCode).toBe(200);
    expect(fresh.json()).toMatchObject({ created: false, reopened: true });
    const reopened = await h.store.getCase(c.id);
    expect(reopened?.status).toBe("open");
    expect(reopened?.reopenCount).toBe(1);
    expect(reopened?.ownerUserId).toBeNull();
    expect(reopened?.evidenceRefs.findingIds).toEqual([f1, f2]);
    expect((await h.store.listCases({ tenantId: TENANT })).length).toBe(1);

    // Owner-only administrative closure is refused (an admin's call).
    const assigned = await assignTo(h, c.id, reopened!.version);
    const ownerAdminClose = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/close`, headers: human("teacher", TEACHER), payload: { expectedVersion: assigned.json().case.version, reason: "no_longer_applicable" } });
    expect(ownerAdminClose.statusCode).toBe(409);
    expect(ownerAdminClose.json().error.fields).toEqual([{ field: "closureCriteria", code: "administrative_closure_requires_admin" }]);
    const badReason = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/close`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: assigned.json().case.version, reason: "done" } });
    expect(badReason.statusCode).toBe(409);
    expect(badReason.json().error.fields).toEqual([{ field: "closureCriteria", code: "closure_reason_not_accepted" }]);

    // Acknowledgement alone never resolves…
    const ack = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/acknowledge`, headers: human("teacher", TEACHER), payload: { expectedVersion: assigned.json().case.version, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    expect(ack.json().case.status).toBe("acknowledged");
    expect(ack.json().case.resolvedAt).toBeNull();
    // …and neither does a delivered notification: the sweep files tasks and the status is untouched.
    await sweep(h, new Date());
    expect((await h.store.getCase(c.id))?.status).toBe("acknowledged");
    // Safeguarding handoff stores the ref — and acts on nothing.
    const sg = await h.app.inject({ method: "POST", url: `/api/support-cases/${c.id}/close`, headers: human("sped_lead", SPED_LEAD), payload: { expectedVersion: ack.json().case.version, reason: "safeguarding_handoff", safeguardingRef: "safeguarding:case-123" } });
    expect(sg.statusCode).toBe(200);
    expect(sg.json().case.safeguardingRef).toBe("safeguarding:case-123");
    expect(sg.json().case.status).toBe("closed");
  });
});
