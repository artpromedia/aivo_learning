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
 *   fix 1    — an `amendment` that binds no version (bare, or plan-only) is
 *              refused (each material change needs its exact-change binding);
 *              a version the plan already moved past is refused at request
 *              time; a sibling's recommendation id and a random one produce
 *              byte-identical refusals; the bound version's CONTENT is pinned
 *              (0289) so an in-place draft edit makes the consent `stale`;
 *              and a grant racing a version activation serializes on the
 *              plan row, so it is refused as stale instead of committing
 *              against a record that just changed.
 *   fix 2    — the consumers OUTSIDE the decision route hold in the 0285
 *              dirty-table window (FK `NOT VALID`, a legacy row of another
 *              learner carrying this plan's id): the activation gate never
 *              applies such a row to FB-CONSENT-SERVICES and folds same-kind
 *              rows newest-first (an older grant + a newer revoke is no
 *              grant); the family overview, the plan JSON export and the
 *              parent package never list or carry it; and a grant racing an
 *              in-place draft edit waits on the version row and is refused
 *              as stale, never committed against drifted content.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvents, learners, spedConsents, spedIepPlans, spedIepVersions, spedOutbox, spedRecommendations, users } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { signJWT } from "@aivo/security";
import { CONSENT_LINKED_RECOMMENDATION_MESSAGES, CONSENT_REFUSALS, CONSENT_REQUEST_REFERENCE_MESSAGES } from "../../lib/consent-binding.js";
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";
import { withLegacyForeignConsent } from "./legacy-consent-fixture.js";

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

describe("fix round 1 — exact-change binding, retired versions, recommendation refusals, content pin, decision serialization", () => {
  it("refuses an amendment that binds no version — bare or plan-only — with the verbatim message, writing nothing; other kinds keep their plan-only / plan-less states", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const before = await consentCount(stack, identity.learnerId);

    const bare = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text." });
    const planOnly = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA });
    for (const denied of [bare, planOnly]) {
      expect(denied.status).toBe(400);
      expect(denied.json.code).toBe("CONSENT_REFERENCE_INVALID");
      expect(denied.json.error).toBe(CONSENT_REQUEST_REFERENCE_MESSAGES.amendmentUnbound);
    }
    expect(bare.body).toBe(planOnly.body);
    expect(await consentCount(stack, identity.learnerId)).toBe(before);

    // A system recommendation is NOT mandatory: a human-authored draft binds an amendment just as well …
    const human = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Human-authored.", versionId: f.versionA1 });
    expect(human.status, human.body).toBe(201);
    expect(human.json.linkedRecommendationId).toBeNull();
    expect(human.json.binding!.state).toBe("waiting");
    // … and the non-amendment kinds are untouched by the rule.
    const planOnlyServices = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Services.", planId: f.planA });
    const planless = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "records_release", consentText: "Records." });
    expect(planOnlyServices.status, planOnlyServices.body).toBe(201);
    expect(planless.status, planless.body).toBe(201);
  }, 60_000);

  it("refuses a request against a version the plan has already moved past — superseded, or a draft older than the active version — at request time", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const before = await consentCount(stack, identity.learnerId);

    // v2 becomes the active version; v1 is still a draft — the plan moved past it.
    await stack.db.update(spedIepVersions).set({ state: "active", activatedAt: new Date() }).where(eq(spedIepVersions.id, f.versionA2));
    await stack.db.update(spedIepPlans).set({ activeVersionId: f.versionA2 }).where(eq(spedIepPlans.id, f.planA));
    const movedPast = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionA1 });
    expect(movedPast.status).toBe(400);
    expect(movedPast.json.code).toBe("CONSENT_REFERENCE_INVALID");
    expect(movedPast.json.error).toBe(CONSENT_REQUEST_REFERENCE_MESSAGES.versionRetired);

    // v1 explicitly superseded: same refusal, same body.
    await stack.db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, f.versionA1));
    const superseded = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionA1 });
    expect(superseded.status).toBe(400);
    expect(superseded.body).toBe(movedPast.body);
    expect(await consentCount(stack, identity.learnerId)).toBe(before);

    // The CURRENT version is still requestable — as is a newer draft (the pending amendment itself).
    const current = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", planId: f.planA, versionId: f.versionA2 });
    expect(current.status, current.body).toBe(201);
    expect(current.json.binding).toEqual({ planId: f.planA, versionId: f.versionA2, versionNumber: 2, activeVersionId: f.versionA2, activeVersionNumber: 2, state: "waiting" });
    const versionA3 = await createDraftVersion(stack.app, identity.caseManager.token, f.planA);
    const newer = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", versionId: versionA3 });
    expect(newer.status, newer.body).toBe(201);
    expect(newer.json.binding!.state).toBe("waiting");
  }, 60_000);

  it("a sibling's same-tenant recommendation id and a random one produce byte-identical refusals (nothing written)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const before = await consentCount(stack, identity.learnerId);
    const [siblingRec] = await stack.db
      .insert(spedRecommendations)
      .values({
        tenantId: identity.tenantId,
        districtId: identity.tenantId,
        schoolId: identity.schoolId,
        learnerId: f.learnerB,
        planId: f.planB,
        baseVersionId: f.versionB1,
        baseVersionHash: `sha256:${crypto.randomUUID()}`,
        origin: "team_member",
        title: "Sibling's change",
        rationale: "Sibling's evidence",
        evidence: [],
        sufficiency: "n/a",
        materiality: "minor",
        patches: [],
        impact: "n/a",
        requiredChain: [],
        state: "open",
        idempotencyKey: crypto.randomUUID(),
        createdBy: identity.caseManager.id,
      })
      .returning({ id: spedRecommendations.id });

    const sibling = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", linkedRecommendationId: siblingRec!.id });
    const unknown = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Consent text.", linkedRecommendationId: crypto.randomUUID() });
    for (const denied of [sibling, unknown]) {
      expect(denied.status).toBe(400);
      expect(denied.json.code).toBe("invalid_linked_recommendation");
      expect(denied.json.error).toBe(CONSENT_LINKED_RECOMMENDATION_MESSAGES.notForLearner);
    }
    expect(sibling.body).toBe(unknown.body);
    expect(sibling.body).not.toContain(siblingRec!.id);
    expect(sibling.body).not.toContain(f.planB);
    expect(await consentCount(stack, identity.learnerId)).toBe(before);
  }, 60_000);

  it("pins the bound version's CONTENT: an in-place draft edit after the request makes the consent stale on the wire, refuses the grant and still allows the decline", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const [draftBefore] = await stack.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionA1));

    const grantable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Grant me.", planId: f.planA, versionId: f.versionA1 });
    const declinable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Decline me.", planId: f.planA, versionId: f.versionA1 });
    expect(grantable.status).toBe(201);
    expect(declinable.status).toBe(201);
    const [stored] = await stack.db.select({ hash: spedConsents.versionContentHash }).from(spedConsents).where(eq(spedConsents.id, grantable.json.id));
    expect(stored!.hash).toBe(draftBefore!.contentHash);
    expect((await listConsents(stack, identity.guardian.token, identity.learnerId)).rows.find((r) => r.id === grantable.json.id)!.binding!.state).toBe("waiting");

    // Staff edit the draft in place (a section / goal / prescription edit rewrites the version's content hash — modelled here at the row).
    await stack.db.update(spedIepVersions).set({ contentHash: `sha256:${crypto.randomUUID()}` }).where(eq(spedIepVersions.id, f.versionA1));

    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    expect(rows.find((r) => r.id === grantable.json.id)!.binding).toEqual({ planId: f.planA, versionId: f.versionA1, versionNumber: 1, activeVersionId: null, activeVersionNumber: null, state: "stale" });

    const grant = await decide(stack, identity.guardian.token, grantable.json.id, "granted");
    expect(grant.status).toBe(409);
    expect(grant.json.code).toBe("CONSENT_BINDING_STALE");
    expect(grant.json.error).toBe(CONSENT_REFUSALS.CONSENT_BINDING_STALE.message);
    const [stillPending] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, grantable.json.id));
    expect(stillPending!.state).toBe("pending");
    expect(await decidedEvents(stack, grantable.json.id)).toHaveLength(0);

    const decline = await decide(stack, identity.guardian.token, declinable.json.id, "declined");
    expect(decline.status, decline.body).toBe(200);
    expect(decline.json.state).toBe("declined");
    expect(decline.json.binding!.state).toBeNull();
  }, 60_000);

  it("a grant racing a version activation serializes on the plan row: it waits for the activation and is then refused as stale, never committed against the retired version", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const f = await seedFixture(stack);
    const { identity } = f;
    const consent = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Race me.", planId: f.planA, versionId: f.versionA1 });
    expect(consent.status).toBe(201);

    // An activation transaction that has ALREADY superseded v1, activated v2
    // and updated the plan head — but not yet committed (the shape of
    // routes/versions.ts' activation and the apply saga's activate step).
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locksTaken!: () => void;
    const locked = new Promise<void>((resolve) => (locksTaken = resolve));
    const activation = stack.db.transaction(async (tx) => {
      await tx.update(spedIepVersions).set({ state: "active", activatedAt: new Date() }).where(eq(spedIepVersions.id, f.versionA2));
      await tx.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, f.versionA1));
      await tx.update(spedIepPlans).set({ activeVersionId: f.versionA2 }).where(eq(spedIepPlans.id, f.planA));
      locksTaken();
      await held;
    });
    await locked;

    // The guardian's grant arrives now. Under the old check-then-act path it
    // would read v1 as current (the activation is uncommitted), then commit
    // a grant bound to a version that is stale the instant the activation
    // commits. Under the lock it blocks on the plan row instead.
    let settled = false;
    const grant = decide(stack, identity.guardian.token, consent.json.id, "granted").then((r) => {
      settled = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 750));
    expect(settled).toBe(false);
    const [whileHeld] = await stack.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, consent.json.id));
    expect(whileHeld!.state).toBe("pending");

    release();
    await activation;
    const result = await grant;
    expect(result.status, result.body).toBe(409);
    expect(result.json.code).toBe("CONSENT_BINDING_STALE");
    const [after] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, consent.json.id));
    expect(after!.state).toBe("pending");
    expect(await decidedEvents(stack, consent.json.id)).toHaveLength(0);
    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    expect(rows.find((r) => r.id === consent.json.id)!.binding!.state).toBe("stale");
  }, 60_000);
});

/* ------------------------------ fix 2 (verify 1) ----------------------------- */

interface ComplianceCheck {
  ruleId: string;
  passed: boolean;
}

/** `POST /plans/:id/activate { dryRun: true }` — the SAME checks the real activation evaluates; only the write is skipped. */
async function activationCheck(s: TestStack, token: string, planId: string, ruleId: string): Promise<ComplianceCheck | undefined> {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${planId}/activate`, headers: { authorization: `Bearer ${token}` }, payload: { dryRun: true } });
  expect(res.statusCode, res.body).toBe(200);
  return (res.json().checks as ComplianceCheck[]).find((c) => c.ruleId === ruleId);
}

/** A consent row of the learner's OWN plan inserted straight into the table (the FKs admit it) with an explicit request time. */
async function insertOwnConsent(s: TestStack, identity: SeededIdentity, kind: string, state: string, requestedAt: Date): Promise<string> {
  const [row] = await s.db
    .insert(spedConsents)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      planId: identity.planId!,
      kind,
      state,
      consentText: `${kind} ${state} at ${requestedAt.toISOString()}`,
      requestedAt,
      requestedBy: identity.caseManager.id,
      decidedByPersonId: state === "pending" ? null : identity.guardian.id,
      decidedAt: state === "pending" ? null : requestedAt,
      createdBy: identity.caseManager.id,
    })
    .returning({ id: spedConsents.id });
  return row!.id;
}

describe("consent consumers outside the decision route — the learner's own rows only, in the 0285 dirty-table window too", () => {
  it("activation gate: a legacy GRANTED initial_services consent of ANOTHER learner carrying this plan's id never satisfies FB-CONSENT-SERVICES, and same-kind rows fold newest-first", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const planId = identity.planId!;
    await createDraftVersion(s.app, identity.caseManager.token, planId); // reason "initial" → the rule applies (initial activation)
    const token = identity.caseManager.token;

    expect((await activationCheck(s, token, planId, "FB-CONSENT-SERVICES"))?.passed).toBe(false);

    // The documented dirty state: FK NOT VALID, another learner's granted row on this plan.
    await withLegacyForeignConsent(
      s.db,
      {
        tenantId: identity.tenantId,
        districtId: identity.tenantId,
        schoolId: identity.schoolId,
        learnerId: crypto.randomUUID(),
        planId,
        kind: "initial_services",
        state: "granted",
        consentText: "Legacy row of another learner.",
        requestedAt: new Date(),
        requestedBy: identity.caseManager.id,
        decidedByPersonId: identity.guardian.id,
        decidedAt: new Date(),
        createdBy: identity.caseManager.id,
      },
      async (legacyId) => {
        // Precondition really holds: the row is in the table under this plan's id.
        expect(await s.db.select({ id: spedConsents.id }).from(spedConsents).where(and(eq(spedConsents.planId, planId), eq(spedConsents.kind, "initial_services")))).toEqual([{ id: legacyId }]);
        const check = await activationCheck(s, token, planId, "FB-CONSENT-SERVICES");
        expect(check?.passed, JSON.stringify(check)).toBe(false);
      },
    );

    // Ordering: the LATEST request per kind decides — older granted + newer revoked is no standing grant; a newer grant is.
    const base = Date.now();
    await insertOwnConsent(s, identity, "initial_services", "granted", new Date(base - 3 * 3_600_000));
    expect((await activationCheck(s, token, planId, "FB-CONSENT-SERVICES"))?.passed).toBe(true);
    await insertOwnConsent(s, identity, "initial_services", "revoked", new Date(base - 2 * 3_600_000));
    expect((await activationCheck(s, token, planId, "FB-CONSENT-SERVICES"))?.passed).toBe(false);
    await insertOwnConsent(s, identity, "initial_services", "granted", new Date(base - 1 * 3_600_000));
    expect((await activationCheck(s, token, planId, "FB-CONSENT-SERVICES"))?.passed).toBe(true);
  }, 90_000);

  it("family overview, plan JSON export and parent package: a legacy PENDING consent of ANOTHER learner carrying this plan's id is neither listed nor carried; the learner's own consent still is", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const planId = identity.planId!;
    const own = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_evaluation", consentText: "Own request: we request your consent to evaluate.", planId });
    expect(own.status, own.body).toBe(201);
    const legacyText = "Legacy pending row of another learner — must never travel.";

    const read = async () => {
      const overview = await s.app.inject({ method: "GET", url: `/api/iep/family/${identity.learnerId}/overview`, headers: { authorization: `Bearer ${identity.guardian.token}` } });
      expect(overview.statusCode, overview.body).toBe(200);
      const planJson = await s.app.inject({ method: "GET", url: `/api/iep/plans/${planId}/export/json`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
      expect(planJson.statusCode, planJson.body).toBe(200);
      const parentPackage = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/export/parent-package`, headers: { authorization: `Bearer ${identity.guardian.token}` } });
      expect(parentPackage.statusCode, parentPackage.body).toBe(200);
      return {
        pendingIds: (overview.json().consentsPending as { id: string }[]).map((c) => c.id),
        planJson: planJson.body,
        planJsonConsentIds: (planJson.json().consents as { id: string }[]).map((c) => c.id),
        parentPackage: parentPackage.body,
        parentPackageConsentIds: (parentPackage.json().consents as { id: string }[]).map((c) => c.id),
      };
    };

    await withLegacyForeignConsent(
      s.db,
      {
        tenantId: identity.tenantId,
        districtId: identity.tenantId,
        schoolId: identity.schoolId,
        learnerId: crypto.randomUUID(),
        planId,
        kind: "amendment",
        state: "pending",
        consentText: legacyText,
        requestedAt: new Date(),
        requestedBy: identity.caseManager.id,
        createdBy: identity.caseManager.id,
      },
      async (legacyId) => {
        expect((await s.db.select({ id: spedConsents.id }).from(spedConsents).where(eq(spedConsents.id, legacyId))).length).toBe(1);
        const views = await read();
        expect(views.pendingIds).toEqual([own.json.id]);
        expect(views.planJsonConsentIds).toEqual([own.json.id]);
        expect(views.parentPackageConsentIds).toEqual([own.json.id]);
        for (const body of [views.planJson, views.parentPackage]) {
          expect(body).not.toContain(legacyId);
          expect(body).not.toContain(legacyText);
        }
      },
    );
  }, 90_000);

  it("a grant racing an in-place draft edit waits on the version row and is then refused as stale — never committed against content that is no longer the pinned content", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedFixture(s);
    const { identity } = f;
    const requested = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Race me.", planId: f.planA, versionId: f.versionA1 });
    expect(requested.status, requested.body).toBe(201);
    const consentId = requested.json.id;

    // A section / goal / prescription edit that has rewritten v1's content
    // hash (routes/version-sections.ts `refreshContentHash`: an UPDATE of
    // sped_iep_versions and nothing else) — not yet committed.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locksTaken!: () => void;
    const locked = new Promise<void>((resolve) => (locksTaken = resolve));
    const edit = s.db.transaction(async (tx) => {
      await tx.update(spedIepVersions).set({ contentHash: `sha256:${crypto.randomUUID()}` }).where(eq(spedIepVersions.id, f.versionA1));
      locksTaken();
      await held;
    });
    await locked;

    let settled = false;
    const grant = decide(s, identity.guardian.token, consentId, "granted").then((r) => {
      settled = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 750));
    const settledWhileEditInFlight = settled;
    const [whileHeld] = await s.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, consentId));

    release();
    await edit;
    const result = await grant;
    const [after] = await s.db.select().from(spedConsents).where(eq(spedConsents.id, consentId));
    const [version] = await s.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionA1));
    const grantedAgainstDriftedContent = result.status === 200 && after!.state === "granted" && after!.versionContentHash !== version!.contentHash;
    expect({ settledWhileEditInFlight, whileHeld: whileHeld!.state, status: result.status, code: result.json.code, state: after!.state, grantedAgainstDriftedContent }).toEqual({
      settledWhileEditInFlight: false,
      whileHeld: "pending",
      status: 409,
      code: "CONSENT_BINDING_STALE",
      state: "pending",
      grantedAgainstDriftedContent: false,
    });
    expect(result.json.error).toBe(CONSENT_REFUSALS.CONSENT_BINDING_STALE.message);
    expect(await decidedEvents(s, consentId)).toHaveLength(0);
    const { rows } = await listConsents(s, identity.guardian.token, identity.learnerId);
    expect(rows.find((r) => r.id === consentId)!.binding!.state).toBe("stale");
  }, 60_000);
});
