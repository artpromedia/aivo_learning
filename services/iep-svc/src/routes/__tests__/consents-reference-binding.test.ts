/**
 * C07 — every consent reference is bound to the authorized learner, through
 * the MOUNTED routes against real Postgres (`AIVO_TEST_DATABASE_URL`, skip
 * cleanly when unset). Pinned here, end to end:
 *
 *   request  — `POST /learners/:id/consents` for a NON-recommendation kind
 *              refuses child B's same-tenant plan, a cross-tenant plan, the
 *              learner's own plan with a foreign version, and an own
 *              version of a different own plan — with ONE message per field
 *              whatever the underlying case, writing nothing and naming no
 *              foreign id; a version alone derives its plan server-side;
 *              a recommendation-bound request refuses a contradictory
 *              planId/versionId instead of picking one; valid human and
 *              recommendation-bound requests store the verified binding and
 *              answer with `binding` (`waiting`, base version number).
 *   decision — a stale base version refuses the GRANT (`CONSENT_BINDING_STALE`)
 *              but not the decline; rights transferred before the decision
 *              refuses the guardian (`CONSENT_DECISION_DENIED`, verbatim) and
 *              admits the eligible student, for a plan-bound AND a plan-less
 *              consent alike (absence of a plan never bypasses the transfer);
 *              a replayed decision / revoke is a 409 that writes nothing
 *              (one outbox event, unchanged row).
 *   schema   — the 0285 composite FKs / CHECK refuse a foreign plan, another
 *              plan's version and a plan-less version at the table itself.
 *   journeys — the existing guardian (list → grant → revoke) and staff
 *              (request → list) flows still complete with the new field.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvents, learners, spedConsents, spedIepPlans, spedIepVersions, spedOutbox, users } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { signJWT } from "@aivo/security";
import { CONSENT_REFUSALS, CONSENT_REQUEST_REFERENCE_MESSAGES } from "../../lib/consent-binding.js";
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const BINDING_KEYS = ["activeVersionId", "activeVersionNumber", "planId", "state", "versionId", "versionNumber"];

interface ConsentBody extends Record<string, unknown> {
  id: string;
  planId: string | null;
  versionId: string | null;
  linkedRecommendationId: string | null;
  state: string;
  boundChange: Record<string, unknown> | null;
  binding: (Record<string, unknown> & { state: string | null; versionNumber: number | null }) | null;
}

interface Fixture {
  identity: SeededIdentity;
  /** Learner A's bootstrap plan head + two drafts on it (v1, v2). */
  planA: string;
  versionA1: string;
  versionA2: string;
  /** A SECOND plan of learner A (own learner, different plan) with its own draft. */
  planA2: string;
  versionA2OfPlanA2: string;
  /** Sibling B under the SAME guardian in the SAME tenant. */
  learnerB: string;
  planB: string;
  versionB1: string;
  /** Another tenant entirely. */
  foreign: SeededIdentity;
  planX: string;
  versionX1: string;
}

/** A plan + one draft version, inserted straight into the tables for a learner the caller is NOT authorized on. */
async function insertPlanWithVersion(s: TestStack, scope: { tenantId: string; schoolId: string; learnerId: string; actorId: string }) {
  const [plan] = await s.db
    .insert(spedIepPlans)
    .values({ tenantId: scope.tenantId, districtId: scope.tenantId, schoolId: scope.schoolId, learnerId: scope.learnerId, lifecycleState: "evidence_collecting", createdBy: scope.actorId, source: "human_entry" })
    .returning();
  const [version] = await s.db
    .insert(spedIepVersions)
    .values({
      tenantId: scope.tenantId,
      districtId: scope.tenantId,
      schoolId: scope.schoolId,
      learnerId: scope.learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "draft",
      contentHash: `sha256:${crypto.randomUUID()}`,
      reason: "initial",
      createdBy: scope.actorId,
      source: "human_entry",
    })
    .returning();
  return { planId: plan!.id, versionId: version!.id };
}

async function seedFixture(s: TestStack): Promise<Fixture> {
  const identity = await seedIdentity(s.db);
  const planA = identity.planId!;
  const versionA1 = await createDraftVersion(s.app, identity.caseManager.token, planA);
  const versionA2 = await createDraftVersion(s.app, identity.caseManager.token, planA);
  const second = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);

  const [siblingUser] = await s.db
    .insert(users)
    .values({ tenantId: identity.tenantId, name: "Test Sibling (user)", role: "LEARNER", email: `sibling-${crypto.randomUUID()}@test.local`, emailVerified: true })
    .returning();
  const [sibling] = await s.db
    .insert(learners)
    .values({ tenantId: identity.tenantId, userId: siblingUser!.id, parentId: identity.guardian.id, name: "Test Sibling", gradeLevel: "3", schoolId: identity.schoolId })
    .returning();
  const b = await insertPlanWithVersion(s, { tenantId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, actorId: identity.caseManager.id });

  const foreign = await seedIdentity(s.db);
  const x = await insertPlanWithVersion(s, { tenantId: foreign.tenantId, schoolId: foreign.schoolId, learnerId: foreign.learnerId, actorId: foreign.caseManager.id });

  return {
    identity,
    planA,
    versionA1,
    versionA2,
    planA2: second.planId,
    versionA2OfPlanA2: second.versionId,
    learnerB: sibling!.id,
    planB: b.planId,
    versionB1: b.versionId,
    foreign,
    planX: x.planId,
    versionX1: x.versionId,
  };
}

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.body, json: res.json() as ConsentBody & { error?: string; code?: string } };
}

async function decide(s: TestStack, token: string, consentId: string, decision: "granted" | "declined") {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: { authorization: `Bearer ${token}` }, payload: { decision } });
  return { status: res.statusCode, body: res.body, json: res.json() as ConsentBody & { error?: string; code?: string } };
}

async function listConsents(s: TestStack, token: string, learnerId: string) {
  const res = await s.app.inject({ method: "GET", url: `/api/iep/learners/${learnerId}/consents`, headers: { authorization: `Bearer ${token}` } });
  expect(res.statusCode, res.body).toBe(200);
  return { body: res.body, rows: res.json() as ConsentBody[] };
}

async function consentCount(s: TestStack, learnerId: string): Promise<number> {
  return (await s.db.select({ id: spedConsents.id }).from(spedConsents).where(eq(spedConsents.learnerId, learnerId))).length;
}

/** The `iep.consent.decided` outbox rows for one consent — the envelope's `payload` is what consumers read. */
async function decidedEvents(s: TestStack, consentId: string) {
  const rows = await s.db.select().from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_CONSENT_DECIDED));
  return rows
    .map((r) => (r.envelope as { payload?: { consentId?: string; decision?: string } }).payload ?? {})
    .filter((payload) => payload.consentId === consentId);
}

/** The eligible student's own token (`self` relationship — `learners.user_id` is the actor). */
async function studentToken(s: TestStack, learnerId: string): Promise<string> {
  const [row] = await s.db.select({ userId: learners.userId, tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
  expect(row?.userId).toBeTruthy();
  return signJWT({ sub: row!.userId!, tenantId: row!.tenantId, role: "LEARNER" }, "30m");
}

describe("POST /learners/:id/consents — every reference is bound to the authorized learner", () => {
  it("refuses child B's same-tenant plan, a cross-tenant plan, a foreign version and a version of a different own plan — same message per field, nothing written, no foreign id echoed", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const before = await consentCount(stack, identity.learnerId);

    const siblingPlan = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Consent text.", planId: f.planB });
    const foreignPlan = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Consent text.", planId: f.planX });
    const unknownPlan = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Consent text.", planId: crypto.randomUUID() });
    for (const denied of [siblingPlan, foreignPlan, unknownPlan]) {
      expect(denied.status).toBe(400);
      expect(denied.json.code).toBe("CONSENT_REFERENCE_INVALID");
      expect(denied.json.error).toBe(CONSENT_REQUEST_REFERENCE_MESSAGES.plan);
    }
    // Existence never leaks: the three denials are byte-identical.
    expect(siblingPlan.body).toBe(foreignPlan.body);
    expect(siblingPlan.body).toBe(unknownPlan.body);
    expect(siblingPlan.body).not.toContain(f.planB);
    expect(foreignPlan.body).not.toContain(f.planX);

    // Own plan, but the version is child B's / another tenant's.
    const ownPlanSiblingVersion = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionB1 });
    const ownPlanForeignVersion = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionX1 });
    const bareForeignVersion = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", versionId: f.versionB1 });
    for (const denied of [ownPlanSiblingVersion, ownPlanForeignVersion, bareForeignVersion]) {
      expect(denied.status).toBe(400);
      expect(denied.json.code).toBe("CONSENT_REFERENCE_INVALID");
      expect(denied.json.error).toBe(CONSENT_REQUEST_REFERENCE_MESSAGES.version);
      expect(denied.body).not.toContain(f.versionB1);
      expect(denied.body).not.toContain(f.versionX1);
    }
    expect(ownPlanSiblingVersion.body).toBe(ownPlanForeignVersion.body);

    // Own learner, own version — of a DIFFERENT own plan: contradictory, refused, never reconciled.
    const mismatch = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionA2OfPlanA2 });
    expect(mismatch.status).toBe(400);
    expect(mismatch.json.code).toBe("CONSENT_REFERENCE_INVALID");
    expect(mismatch.json.error).toBe(CONSENT_REQUEST_REFERENCE_MESSAGES.versionPlanMismatch);

    // A guardian cannot request at all (consent.request is case-manager authority) — and that denial writes nothing either.
    const guardian = await requestConsent(stack, identity.guardian.token, identity.learnerId, { kind: "initial_services", consentText: "Consent text.", planId: f.planA });
    expect(guardian.status).toBe(403);

    expect(await consentCount(stack, identity.learnerId)).toBe(before);
  }, 60_000);

  it("stores a valid human (non-recommendation) request with its verified binding, derives the plan from a bare version, and admits plan-less kinds", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;

    const human = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "I consent to the described human-authored amendment.", planId: f.planA, versionId: f.versionA1 });
    expect(human.status, human.body).toBe(201);
    expect(human.json.planId).toBe(f.planA);
    expect(human.json.versionId).toBe(f.versionA1);
    expect(human.json.linkedRecommendationId).toBeNull();
    expect(human.json.boundChange).toBeNull();
    expect(Object.keys(human.json.binding!).sort()).toEqual(BINDING_KEYS);
    expect(human.json.binding).toEqual({ planId: f.planA, versionId: f.versionA1, versionNumber: 1, activeVersionId: null, activeVersionNumber: null, state: "waiting" });

    // versionId alone: the plan is the version's own plan, derived server-side.
    const derived = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", versionId: f.versionA2OfPlanA2 });
    expect(derived.status, derived.body).toBe(201);
    expect(derived.json.planId).toBe(f.planA2);
    expect(derived.json.versionId).toBe(f.versionA2OfPlanA2);
    expect(derived.json.binding!.state).toBe("waiting");

    // Plan-bound only (no version): a real workflow state — binding carries the plan, no version, nothing outstanding on a version.
    const planOnly = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_evaluation", consentText: "We request your consent to evaluate.", planId: f.planA });
    expect(planOnly.status, planOnly.body).toBe(201);
    expect(planOnly.json.binding).toEqual({ planId: f.planA, versionId: null, versionNumber: null, activeVersionId: null, activeVersionNumber: null, state: null });

    // No plan at all (records release before any plan): binding null, stored with no references.
    const planless = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "records_release", consentText: "Release of records." });
    expect(planless.status, planless.body).toBe(201);
    expect(planless.json.planId).toBeNull();
    expect(planless.json.versionId).toBeNull();
    expect(planless.json.binding).toBeNull();

    // The list (guardian AND staff) carries the same binding the 201 did.
    const guardianList = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const staffList = await listConsents(stack, identity.caseManager.token, identity.learnerId);
    for (const rows of [guardianList.rows, staffList.rows]) {
      expect(rows.find((r) => r.id === human.json.id)!.binding).toEqual(human.json.binding);
      expect(rows.find((r) => r.id === derived.json.id)!.binding).toEqual(derived.json.binding);
      expect(rows.find((r) => r.id === planless.json.id)!.binding).toBeNull();
    }
  }, 60_000);

  it("keeps the canonical recommendation binding: contradictory planId/versionId are refused with the F11 code, a valid link pins plan + base version and answers waiting", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const created = await stack.app.inject({
      method: "POST",
      url: `/api/iep/plans/${f.planA}/recommendations`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        baseVersionId: f.versionA1,
        title: "Add a preferential-seating accommodation",
        rationale: "Recent classroom evidence supports it",
        evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        sufficiency: "Sufficient evidence per the case manager's review.",
        materiality: "material",
        patches: [{ kind: "add_accommodation", accommodation: { name: "Preferential seating", description: "Seat near the front.", context: ["instruction"], settings: ["general education classroom"], evidence: [] } }],
        impact: "A seat near the front of the room.",
        idempotencyKey: crypto.randomUUID(),
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const recommendationId = created.json().id as string;
    const before = await consentCount(stack, identity.learnerId);

    const wrongPlan = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", linkedRecommendationId: recommendationId, planId: f.planA2 });
    expect(wrongPlan.status).toBe(400);
    expect(wrongPlan.json.code).toBe("invalid_linked_recommendation");
    expect(wrongPlan.json.error).toBe("planId does not match the linked recommendation's plan.");
    const wrongVersion = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", linkedRecommendationId: recommendationId, versionId: f.versionA2 });
    expect(wrongVersion.status).toBe(400);
    expect(wrongVersion.json.code).toBe("invalid_linked_recommendation");
    expect(wrongVersion.json.error).toBe("versionId does not match the linked recommendation's base version.");
    expect(await consentCount(stack, identity.learnerId)).toBe(before);

    const bound = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "I agree to the described amendment.", linkedRecommendationId: recommendationId });
    expect(bound.status, bound.body).toBe(201);
    expect(bound.json.planId).toBe(f.planA);
    expect(bound.json.versionId).toBe(f.versionA1);
    expect(bound.json.boundChange!.recommendationId).toBe(recommendationId);
    expect(bound.json.boundChange!.state).toBe("open");
    expect(bound.json.boundChange!.baseVersionNumber).toBe(1);
    expect(bound.json.binding).toEqual({ planId: f.planA, versionId: f.versionA1, versionNumber: 1, activeVersionId: null, activeVersionNumber: null, state: "waiting" });
  }, 60_000);
});

describe("consent decisions re-verify the binding and the CURRENT authority", () => {
  it("refuses to GRANT a stale base version (verbatim code + message), still allows the decline, writes nothing on the refusal", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const grantable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Grant me.", planId: f.planA, versionId: f.versionA1 });
    const declinable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Decline me.", planId: f.planA, versionId: f.versionA1 });
    expect(grantable.status).toBe(201);
    expect(declinable.status).toBe(201);

    // The plan moves on: v2 becomes the active version, v1 is superseded.
    await stack.db.update(spedIepVersions).set({ state: "active", activatedAt: new Date() }).where(eq(spedIepVersions.id, f.versionA2));
    await stack.db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, f.versionA1));
    await stack.db.update(spedIepPlans).set({ activeVersionId: f.versionA2 }).where(eq(spedIepPlans.id, f.planA));

    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    expect(rows.find((r) => r.id === grantable.json.id)!.binding).toEqual({ planId: f.planA, versionId: f.versionA1, versionNumber: 1, activeVersionId: f.versionA2, activeVersionNumber: 2, state: "stale" });

    const grant = await decide(stack, identity.guardian.token, grantable.json.id, "granted");
    expect(grant.status).toBe(409);
    expect(grant.json.code).toBe("CONSENT_BINDING_STALE");
    expect(grant.json.error).toBe(CONSENT_REFUSALS.CONSENT_BINDING_STALE.message);
    const [stillPending] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, grantable.json.id));
    expect(stillPending!.state).toBe("pending");
    expect(stillPending!.decidedAt).toBeNull();
    expect(await decidedEvents(stack, grantable.json.id)).toHaveLength(0);

    const decline = await decide(stack, identity.guardian.token, declinable.json.id, "declined");
    expect(decline.status, decline.body).toBe(200);
    expect(decline.json.state).toBe("declined");
    expect(decline.json.binding!.state).toBeNull();
    expect(decline.json.binding!.versionNumber).toBe(1);
    expect(await decidedEvents(stack, declinable.json.id)).toHaveLength(1);
  }, 60_000);

  it("rights transferred before the decision: the guardian is refused verbatim (nothing written, audited), the eligible student decides — for a plan-bound AND a plan-less consent", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const planBound = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Plan-bound.", planId: f.planA, versionId: f.versionA1 });
    const planless = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "records_release", consentText: "Plan-less." });
    expect(planBound.status).toBe(201);
    expect(planless.status).toBe(201);

    // The guardian reads both (still the family's view) — then the learner's rights transfer.
    expect((await listConsents(stack, identity.guardian.token, identity.learnerId)).rows.map((r) => r.id)).toEqual(expect.arrayContaining([planBound.json.id, planless.json.id]));
    await stack.db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(eq(spedIepPlans.id, f.planA));

    for (const consent of [planBound, planless]) {
      const denied = await decide(stack, identity.guardian.token, consent.json.id, "granted");
      expect(denied.status).toBe(403);
      expect(denied.json.code).toBe("CONSENT_DECISION_DENIED");
      expect(denied.json.error).toBe(CONSENT_REFUSALS.CONSENT_DECISION_DENIED.message);
      // Never a hint about which case applies, no plan/authority metadata.
      expect(denied.body).not.toContain("transfer");
      expect(denied.body).not.toContain(f.planA);
      const [row] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, consent.json.id));
      expect(row!.state).toBe("pending");
      expect(await decidedEvents(stack, consent.json.id)).toHaveLength(0);
      const audits = await stack.db.select().from(auditEvents).where(and(eq(auditEvents.eventType, "IEP_ACCESS_DENIED"), eq(auditEvents.resourceId, consent.json.id)));
      expect(audits).toHaveLength(1);
    }
    // The guardian keeps the VIEW path.
    expect((await listConsents(stack, identity.guardian.token, identity.learnerId)).rows).toHaveLength(2);

    const student = await studentToken(stack, identity.learnerId);
    const grantedBound = await decide(stack, student, planBound.json.id, "granted");
    expect(grantedBound.status, grantedBound.body).toBe(200);
    expect(grantedBound.json.state).toBe("granted");
    expect(grantedBound.json.binding!.state).toBe("waiting");
    const grantedPlanless = await decide(stack, student, planless.json.id, "declined");
    expect(grantedPlanless.status, grantedPlanless.body).toBe(200);
    expect(grantedPlanless.json.state).toBe("declined");

    // Before the transfer the same student token holds NO decision authority (guardian-only).
    const g = await seedFixture(stack);
    const early = await requestConsent(stack, g.identity.caseManager.token, g.identity.learnerId, { kind: "initial_services", consentText: "Early." , planId: g.planA });
    const earlyStudent = await decide(stack, await studentToken(stack, g.identity.learnerId), early.json.id, "granted");
    expect(earlyStudent.status).toBe(403);
    expect(earlyStudent.json.code).toBe("CONSENT_DECISION_DENIED");
  }, 60_000);

  it("replays are 409s that write nothing: one decided event, one revoked event, unchanged rows", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const consent = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Replay me.", planId: f.planA, versionId: f.versionA1 });
    expect(consent.status).toBe(201);

    const first = await decide(stack, identity.guardian.token, consent.json.id, "granted");
    expect(first.status, first.body).toBe(200);
    const replay = await decide(stack, identity.guardian.token, consent.json.id, "granted");
    expect(replay.status).toBe(409);
    expect(replay.json.code).toBe("already_decided");
    const flip = await decide(stack, identity.guardian.token, consent.json.id, "declined");
    expect(flip.status).toBe(409);
    const [afterReplay] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, consent.json.id));
    expect(afterReplay!.state).toBe("granted");
    expect(afterReplay!.decidedAt?.toISOString()).toBe(first.json.decidedAt);
    expect(await decidedEvents(stack, consent.json.id)).toHaveLength(1);

    const revoke = async () =>
      stack!.app.inject({ method: "POST", url: `/api/iep/consents/${consent.json.id}/revoke`, headers: { authorization: `Bearer ${identity.guardian.token}` }, payload: { reason: "Changed my mind." } });
    const revoked = await revoke();
    expect(revoked.statusCode, revoked.body).toBe(200);
    expect((revoked.json() as ConsentBody).binding!.state).toBeNull();
    const revokeReplay = await revoke();
    expect(revokeReplay.statusCode).toBe(409);
    expect(revokeReplay.json().code).toBe("not_granted");
    const events = await decidedEvents(stack, consent.json.id);
    expect(events.map((e) => e.decision).sort()).toEqual(["granted", "revoked"]);
  }, 60_000);
});

describe("sped_consents structural ownership (migration 0285)", () => {
  it("refuses a foreign plan, another plan's version and a plan-less version at the table", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const base = {
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      kind: "initial_services",
      state: "pending",
      consentText: "Direct insert.",
      requestedAt: new Date(),
      requestedBy: identity.caseManager.id,
      createdBy: identity.caseManager.id,
    };
    const pgCode = async (values: Record<string, unknown>) => {
      try {
        await stack!.db.insert(spedConsents).values({ ...base, ...values });
        return "inserted";
      } catch (err) {
        return (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code ?? String(err);
      }
    };
    expect(await pgCode({ planId: f.planB })).toBe("23503");
    expect(await pgCode({ planId: f.planX })).toBe("23503");
    expect(await pgCode({ planId: f.planA, versionId: f.versionB1 })).toBe("23503");
    expect(await pgCode({ planId: f.planA, versionId: f.versionA2OfPlanA2 })).toBe("23503");
    expect(await pgCode({ versionId: f.versionA1 })).toBe("23514");
    // The real nullable workflow states stay storable.
    expect(await pgCode({ planId: f.planA, versionId: f.versionA1 })).toBe("inserted");
    expect(await pgCode({ planId: f.planA })).toBe("inserted");
    expect(await pgCode({})).toBe("inserted");
  }, 60_000);
});
