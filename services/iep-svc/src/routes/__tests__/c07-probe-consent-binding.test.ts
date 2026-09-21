/**
 * C07 verification probes — adversarial checks against the MOUNTED consent
 * routes on real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when
 * unset). Written by the C07 verifier to refute the implementation claims;
 * kept as regression tests where the behaviour is a requirement of the
 * slice:
 *
 *   1. decision authority is LEARNER-level: a rights transfer recorded on
 *      a DIFFERENT plan of the same learner moves authority for a consent
 *      bound to another plan and for a plan-less consent; a transfer on a
 *      sibling's plan does not touch this learner's consents;
 *   2. a same-tenant parent with no relationship to the learner gets the
 *      byte-identical `CONSENT_DECISION_DENIED` body the displaced guardian
 *      gets (no case hint, no plan id), and the row stays pending;
 *   3. a RECOMMENDATION-bound consent whose base version the plan moved
 *      past is `stale` on the wire, refused on grant, still declinable —
 *      and the refusal writes nothing.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { learners, spedConsents, spedIepPlans, spedIepVersions, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { CONSENT_REFUSALS } from "../../lib/consent-binding.js";
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

interface ConsentBody extends Record<string, unknown> {
  id: string;
  planId: string | null;
  versionId: string | null;
  state: string;
  boundChange: Record<string, unknown> | null;
  binding: (Record<string, unknown> & { state: string | null }) | null;
  error?: string;
  code?: string;
}

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.body, json: res.json() as ConsentBody };
}

async function decide(s: TestStack, token: string, consentId: string, decision: "granted" | "declined") {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: { authorization: `Bearer ${token}` }, payload: { decision } });
  return { status: res.statusCode, body: res.body, json: res.json() as ConsentBody };
}

async function listConsents(s: TestStack, token: string, learnerId: string): Promise<ConsentBody[]> {
  const res = await s.app.inject({ method: "GET", url: `/api/iep/learners/${learnerId}/consents`, headers: { authorization: `Bearer ${token}` } });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as ConsentBody[];
}

async function studentToken(s: TestStack, learnerId: string): Promise<string> {
  const [row] = await s.db.select({ userId: learners.userId, tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
  return signJWT({ sub: row!.userId!, tenantId: row!.tenantId, role: "LEARNER" }, "30m");
}

/** Sibling under the SAME guardian, same tenant, with a plan inserted straight into the tables. */
async function seedSibling(s: TestStack, identity: SeededIdentity): Promise<{ learnerB: string; planB: string }> {
  const [siblingUser] = await s.db
    .insert(users)
    .values({ tenantId: identity.tenantId, name: "Probe Sibling (user)", role: "LEARNER", email: `sibling-${crypto.randomUUID()}@test.local`, emailVerified: true })
    .returning();
  const [sibling] = await s.db
    .insert(learners)
    .values({ tenantId: identity.tenantId, userId: siblingUser!.id, parentId: identity.guardian.id, name: "Probe Sibling", gradeLevel: "3", schoolId: identity.schoolId })
    .returning();
  const [plan] = await s.db
    .insert(spedIepPlans)
    .values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, lifecycleState: "evidence_collecting", createdBy: identity.caseManager.id, source: "human_entry" })
    .returning();
  return { learnerB: sibling!.id, planB: plan!.id };
}

/** Move the plan on: `next` becomes the active version, `previous` is superseded. */
async function supersede(s: TestStack, planId: string, previous: string, next: string) {
  await s.db.update(spedIepVersions).set({ state: "active", activatedAt: new Date() }).where(eq(spedIepVersions.id, next));
  await s.db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, previous));
  await s.db.update(spedIepPlans).set({ activeVersionId: next }).where(eq(spedIepPlans.id, planId));
}

describe("C07 probe — decision authority is a learner-level fact", () => {
  it("a rights transfer on ANOTHER plan of the same learner displaces the guardian for a plan-bound and a plan-less consent; a sibling's transfer does not", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const identity = await seedIdentity(stack.db);
    const planA = identity.planId!;
    const versionA1 = await createDraftVersion(stack.app, identity.caseManager.token, planA);
    const second = await createDraftPlanAndVersion(stack.app, identity.caseManager.token, identity.learnerId);
    const sibling = await seedSibling(stack, identity);

    // Sibling's rights transfer: nothing changes for this learner.
    await stack.db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(eq(spedIepPlans.id, sibling.planB));
    const unaffected = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Unaffected.", planId: planA, versionId: versionA1 });
    expect(unaffected.status, unaffected.body).toBe(201);
    const granted = await decide(stack, identity.guardian.token, unaffected.json.id, "granted");
    expect(granted.status, granted.body).toBe(200);

    // The learner's OWN other plan records the transfer — the consent bound to planA and the plan-less one both follow it.
    const bound = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Bound to plan A.", planId: planA, versionId: versionA1 });
    const planless = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "records_release", consentText: "No plan." });
    expect(bound.status).toBe(201);
    expect(planless.status).toBe(201);
    await stack.db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(eq(spedIepPlans.id, second.planId));

    for (const consent of [bound, planless]) {
      const denied = await decide(stack, identity.guardian.token, consent.json.id, "granted");
      expect(denied.status).toBe(403);
      expect(denied.json.code).toBe("CONSENT_DECISION_DENIED");
      expect(denied.body).not.toContain(planA);
      expect(denied.body).not.toContain(second.planId);
      const [row] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, consent.json.id));
      expect(row!.state).toBe("pending");
    }
    const student = await studentToken(stack, identity.learnerId);
    expect((await decide(stack, student, bound.json.id, "granted")).status).toBe(200);
    expect((await decide(stack, student, planless.json.id, "declined")).status).toBe(200);
  }, 60_000);

  it("a same-tenant parent with no relationship to the learner is refused with the byte-identical body the displaced guardian receives", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const identity = await seedIdentity(stack.db);
    const planA = identity.planId!;
    const consent = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Decide me.", planId: planA });
    expect(consent.status).toBe(201);

    const [strangerUser] = await stack.db
      .insert(users)
      .values({ tenantId: identity.tenantId, name: "Unrelated Parent", role: "PARENT", email: `stranger-${crypto.randomUUID()}@test.local`, emailVerified: true })
      .returning();
    const stranger = await signJWT({ sub: strangerUser!.id, tenantId: identity.tenantId, role: "PARENT" }, "30m");
    const strangerDenied = await decide(stack, stranger, consent.json.id, "granted");
    expect(strangerDenied.status).toBe(403);
    expect(strangerDenied.json.code).toBe("CONSENT_DECISION_DENIED");
    expect(strangerDenied.json.error).toBe(CONSENT_REFUSALS.CONSENT_DECISION_DENIED.message);

    await stack.db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(eq(spedIepPlans.id, planA));
    const guardianDenied = await decide(stack, identity.guardian.token, consent.json.id, "granted");
    expect(guardianDenied.status).toBe(403);
    expect(guardianDenied.body).toBe(strangerDenied.body);
    expect(guardianDenied.body).not.toContain(planA);
    const [row] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, consent.json.id));
    expect(row!.state).toBe("pending");
    expect(row!.decidedByPersonId).toBeNull();
  }, 60_000);
});

describe("C07 probe — recommendation-bound consents re-verify the base version", () => {
  it("is stale on the wire once the plan moved past the base, refuses the grant, still allows the decline, writes nothing on the refusal", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const identity = await seedIdentity(stack.db);
    const planA = identity.planId!;
    const versionA1 = await createDraftVersion(stack.app, identity.caseManager.token, planA);
    const versionA2 = await createDraftVersion(stack.app, identity.caseManager.token, planA);
    const created = await stack.app.inject({
      method: "POST",
      url: `/api/iep/plans/${planA}/recommendations`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        baseVersionId: versionA1,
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

    const grantable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Grant me.", linkedRecommendationId: recommendationId });
    const declinable = await requestConsent(stack, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Decline me.", linkedRecommendationId: recommendationId });
    expect(grantable.status, grantable.body).toBe(201);
    expect(declinable.status, declinable.body).toBe(201);
    expect(grantable.json.binding!.state).toBe("waiting");

    await supersede(stack, planA, versionA1, versionA2);

    const rows = await listConsents(stack, identity.guardian.token, identity.learnerId);
    expect(rows.find((r) => r.id === grantable.json.id)!.binding).toMatchObject({ planId: planA, versionId: versionA1, activeVersionId: versionA2, state: "stale" });
    expect(rows.find((r) => r.id === grantable.json.id)!.boundChange).toMatchObject({ recommendationId });

    const grant = await decide(stack, identity.guardian.token, grantable.json.id, "granted");
    expect(grant.status).toBe(409);
    expect(grant.json.code).toBe("CONSENT_BINDING_STALE");
    expect(grant.json.error).toBe(CONSENT_REFUSALS.CONSENT_BINDING_STALE.message);
    const [still] = await stack.db.select().from(spedConsents).where(eq(spedConsents.id, grantable.json.id));
    expect(still!.state).toBe("pending");

    const decline = await decide(stack, identity.guardian.token, declinable.json.id, "declined");
    expect(decline.status, decline.body).toBe(200);
    expect(decline.json.state).toBe("declined");
    expect(decline.json.binding!.state).toBeNull();
  }, 60_000);
});
