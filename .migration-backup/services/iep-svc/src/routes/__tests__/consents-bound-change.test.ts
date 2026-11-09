/**
 * D03 §2 / A08 — the exact change a guardian is asked to consent to is
 * READABLE on the consent wire (real Postgres via `AIVO_TEST_DATABASE_URL`,
 * skip cleanly when unset). `GET /learners/:id/consents` and
 * `GET /consents/:id` are a guardian's only reads of a consent — the
 * recommendation routes are `requireStaffOnLearner` — so `boundChange` is
 * where the family card gets the title, the recommendation's own patches,
 * the base version NUMBER and the evidence count from. Three things are
 * pinned here against the real routes and the real serializer:
 *
 *   1. a guardian and a staff reader receive the SAME `boundChange`, with the
 *      recommendation's own patches and the number of ITS base version (not
 *      the plan's latest), and no evidence refs or requesting-user id;
 *   2. a consent whose link points at another learner's recommendation —
 *      even a sibling under the SAME guardian in the SAME tenant, and a row
 *      in another tenant — serializes `boundChange: null`, and that
 *      recommendation's title never reaches the body;
 *   3. an unbound consent serializes `null`, and the declared response
 *      schema lets the field through (a passthrough that dropped it would
 *      fail every assertion below);
 *   4. the decision and revoke responses are the SAME row shape — the
 *      family card replaces the listed row with the response, so a response
 *      without `boundChange` would drop the change it was showing — and the
 *      per-row learner check holds on those responses too.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { learners, spedConsents, spedIepPlans, spedIepVersions, spedRecommendations, users } from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const BOUND_TITLE = "Raise the reading-fluency target and add preferential seating";
const SIBLING_TITLE = "Sibling-only change that must never appear on this learner's wire";
const FOREIGN_TITLE = "Other-tenant change that must never appear on this learner's wire";

/** Two typed patches: one from→to pair and one addition — the exact rows the family card prints. */
const PATCHES = [
  {
    kind: "update_goal_target",
    goalId: "9a1d3c52-5b6e-4f70-8a91-2c3d4e5f6a7b",
    from: { targetStatement: "80 words per minute across three consecutive weekly probes." },
    to: { targetStatement: "90 words per minute across three consecutive weekly probes." },
  },
  {
    kind: "add_accommodation",
    accommodation: {
      name: "Preferential seating",
      description: "Seat near the front of the room, away from high-traffic areas.",
      context: ["instruction"],
      settings: ["general education classroom"],
      evidence: [],
    },
  },
];

const EVIDENCE = [
  { evidenceId: "e1a2b3c4-1111-4111-8111-aaaaaaaaaaaa", kind: "goal_observation" },
  { evidenceId: "e1a2b3c4-2222-4222-8222-bbbbbbbbbbbb", kind: "assessment" },
];

const BOUND_CHANGE_KEYS = [
  "baseVersionId",
  "baseVersionNumber",
  "createdAt",
  "evidenceCount",
  "impact",
  "materiality",
  "origin",
  "patches",
  "rationale",
  "recommendationId",
  "state",
  "title",
];

interface Seeded {
  identity: SeededIdentity;
  planId: string;
  /** The recommendation's base (version number 1). */
  baseVersionId: string;
  /** A later draft (version number 2) — proves the wire numbers the BASE, not the latest. */
  laterVersionId: string;
  recommendationId: string;
  boundConsentId: string;
  unboundConsentId: string;
  siblingBoundConsentId: string;
  foreignBoundConsentId: string;
}

function recommendationBody(baseVersionId: string) {
  return {
    baseVersionId,
    title: BOUND_TITLE,
    rationale: "Three probes show the current target is met; the seating change supports attention.",
    evidence: EVIDENCE,
    sufficiency: "Sufficient evidence per the case manager's review.",
    materiality: "material",
    patches: PATCHES,
    impact: "A higher fluency target and a seat near the front of the room.",
    idempotencyKey: crypto.randomUUID(),
  };
}

/** A recommendation for a different learner, inserted straight into the tables (no route lets a consent point at it). */
async function insertRecommendationForLearner(
  s: TestStack,
  scope: { tenantId: string; schoolId: string; learnerId: string; actorId: string },
  title: string,
): Promise<string> {
  const [plan] = await s.db
    .insert(spedIepPlans)
    .values({
      tenantId: scope.tenantId,
      districtId: scope.tenantId,
      schoolId: scope.schoolId,
      learnerId: scope.learnerId,
      lifecycleState: "evidence_collecting",
      createdBy: scope.actorId,
      source: "human_entry",
    })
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
  const [rec] = await s.db
    .insert(spedRecommendations)
    .values({
      tenantId: scope.tenantId,
      districtId: scope.tenantId,
      schoolId: scope.schoolId,
      learnerId: scope.learnerId,
      planId: plan!.id,
      baseVersionId: version!.id,
      baseVersionHash: version!.contentHash,
      origin: "team_member",
      title,
      rationale: "Fixture rationale.",
      evidence: EVIDENCE.slice(0, 1),
      sufficiency: "Fixture sufficiency.",
      materiality: "minor",
      patches: PATCHES.slice(1),
      requiredChain: [],
      impact: "Fixture impact.",
      idempotencyKey: crypto.randomUUID(),
      createdBy: scope.actorId,
      source: "human_entry",
    })
    .returning();
  return rec!.id;
}

/** A consent row on THIS learner whose link points elsewhere — bypasses the request route's validation on purpose. */
async function insertConsentLinkedTo(s: TestStack, identity: SeededIdentity, versionId: string, linkedRecommendationId: string): Promise<string> {
  const [row] = await s.db
    .insert(spedConsents)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      planId: identity.planId!,
      versionId,
      linkedRecommendationId,
      kind: "amendment",
      state: "pending",
      consentText: "Consent text for a link the request route would have refused.",
      requestedAt: new Date(),
      requestedBy: identity.caseManager.id,
      language: "en",
      createdBy: identity.caseManager.id,
    })
    .returning();
  return row!.id;
}

async function seedAll(s: TestStack): Promise<Seeded> {
  const identity = await seedIdentity(s.db);
  const planId = identity.planId!;
  const baseVersionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  const laterVersionId = await createDraftVersion(s.app, identity.caseManager.token, planId);

  const created = await s.app.inject({
    method: "POST",
    url: `/api/iep/plans/${planId}/recommendations`,
    headers: { authorization: `Bearer ${identity.caseManager.token}` },
    payload: recommendationBody(baseVersionId),
  });
  expect(created.statusCode).toBe(201);
  const recommendationId = created.json().id as string;

  const bound = await s.app.inject({
    method: "POST",
    url: `/api/iep/learners/${identity.learnerId}/consents`,
    headers: { authorization: `Bearer ${identity.caseManager.token}` },
    payload: { kind: "amendment", consentText: "I agree to the described amendment.", linkedRecommendationId: recommendationId },
  });
  expect(bound.statusCode).toBe(201);

  const unbound = await s.app.inject({
    method: "POST",
    url: `/api/iep/learners/${identity.learnerId}/consents`,
    headers: { authorization: `Bearer ${identity.caseManager.token}` },
    payload: { kind: "initial_services", consentText: "I agree to the initial provision of services." },
  });
  expect(unbound.statusCode).toBe(201);

  // A sibling under the SAME guardian in the SAME tenant: the guardian is
  // authorized on both learners, which is exactly why a per-row learner
  // check (not a tenant filter) is what keeps the sibling's change off this
  // learner's consent.
  const [siblingUser] = await s.db
    .insert(users)
    .values({ tenantId: identity.tenantId, name: "Test Sibling (user)", role: "LEARNER", email: `sibling-${crypto.randomUUID()}@test.local`, emailVerified: true })
    .returning();
  const [sibling] = await s.db
    .insert(learners)
    .values({ tenantId: identity.tenantId, userId: siblingUser!.id, parentId: identity.guardian.id, name: "Test Sibling", gradeLevel: "3", schoolId: identity.schoolId })
    .returning();
  const siblingRecommendationId = await insertRecommendationForLearner(
    s,
    { tenantId: identity.tenantId, schoolId: identity.schoolId, learnerId: sibling!.id, actorId: identity.caseManager.id },
    SIBLING_TITLE,
  );
  const siblingBoundConsentId = await insertConsentLinkedTo(s, identity, baseVersionId, siblingRecommendationId);

  // Another tenant entirely.
  const other = await seedIdentity(s.db);
  const foreignRecommendationId = await insertRecommendationForLearner(
    s,
    { tenantId: other.tenantId, schoolId: other.schoolId, learnerId: other.learnerId, actorId: other.caseManager.id },
    FOREIGN_TITLE,
  );
  const foreignBoundConsentId = await insertConsentLinkedTo(s, identity, baseVersionId, foreignRecommendationId);

  return {
    identity,
    planId,
    baseVersionId,
    laterVersionId,
    recommendationId,
    boundConsentId: bound.json().id as string,
    unboundConsentId: unbound.json().id as string,
    siblingBoundConsentId,
    foreignBoundConsentId,
  };
}

async function listConsents(s: TestStack, token: string, learnerId: string) {
  const res = await s.app.inject({ method: "GET", url: `/api/iep/learners/${learnerId}/consents`, headers: { authorization: `Bearer ${token}` } });
  expect(res.statusCode).toBe(200);
  return { body: res.body, rows: res.json() as Array<Record<string, unknown> & { id: string; boundChange: Record<string, unknown> | null }> };
}

async function readConsent(s: TestStack, token: string, consentId: string) {
  const res = await s.app.inject({ method: "GET", url: `/api/iep/consents/${consentId}`, headers: { authorization: `Bearer ${token}` } });
  expect(res.statusCode).toBe(200);
  return { body: res.body, row: res.json() as Record<string, unknown> & { id: string; boundChange: Record<string, unknown> | null } };
}

describe("consent reads carry the bound change (guardian)", () => {
  it("lists the consent with the recommendation's own patches, its base version number and the evidence count — and nothing more", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    // The sanity anchor for the whole feature: the guardian cannot read the
    // recommendation itself, so the consent wire is their only view of it.
    const direct = await stack.app.inject({
      method: "GET",
      url: `/api/iep/recommendations/${seeded.recommendationId}`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
    });
    expect(direct.statusCode).toBe(403);

    const [base] = await stack.db.select({ versionNumber: spedIepVersions.versionNumber }).from(spedIepVersions).where(eq(spedIepVersions.id, seeded.baseVersionId));
    const [later] = await stack.db.select({ versionNumber: spedIepVersions.versionNumber }).from(spedIepVersions).where(eq(spedIepVersions.id, seeded.laterVersionId));
    expect(base!.versionNumber).toBe(1);
    expect(later!.versionNumber).toBe(2);

    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const bound = rows.find((r) => r.id === seeded.boundConsentId)!;
    expect(bound).toBeDefined();
    // Every pre-existing row field survives the declared schema.
    expect(bound.linkedRecommendationId).toBe(seeded.recommendationId);
    expect(bound.versionId).toBe(seeded.baseVersionId);
    expect(bound.consentText).toBe("I agree to the described amendment.");
    expect(bound.state).toBe("pending");

    const change = bound.boundChange!;
    expect(change).not.toBeNull();
    expect(Object.keys(change).sort()).toEqual(BOUND_CHANGE_KEYS);
    expect(change.recommendationId).toBe(seeded.recommendationId);
    expect(change.title).toBe(BOUND_TITLE);
    expect(change.rationale).toBe("Three probes show the current target is met; the seating change supports attention.");
    expect(change.impact).toBe("A higher fluency target and a seat near the front of the room.");
    // `origin` is the responsible source on the wire; the requesting user's id is not.
    expect(change.origin).toBe("team_member");
    expect(change.state).toBe("open");
    expect(change.materiality).toBe("material");
    // The recommendation's OWN base version and ITS number — not the plan's latest draft.
    expect(change.baseVersionId).toBe(seeded.baseVersionId);
    expect(change.baseVersionNumber).toBe(1);
    // The patch array is the recommendation's, unchanged.
    expect(change.patches).toEqual(PATCHES);
    // Citations stay off the guardian wire; only the count travels.
    expect(change.evidenceCount).toBe(2);
    expect(change).not.toHaveProperty("evidence");
    expect(typeof change.createdAt).toBe("string");
    expect(Number.isNaN(Date.parse(change.createdAt as string))).toBe(false);
  }, 60_000);

  it("serializes null for a link to another learner's recommendation (sibling under the same guardian, or another tenant) and never prints its title", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    const { body, rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    expect(rows.map((r) => r.id).sort()).toEqual(
      [seeded.boundConsentId, seeded.unboundConsentId, seeded.siblingBoundConsentId, seeded.foreignBoundConsentId].sort(),
    );

    const sibling = rows.find((r) => r.id === seeded.siblingBoundConsentId)!;
    expect(sibling.boundChange).toBeNull();
    const foreign = rows.find((r) => r.id === seeded.foreignBoundConsentId)!;
    expect(foreign.boundChange).toBeNull();
    // The raw body is the honest check: no field, nested or otherwise, leaks the other learners' changes.
    expect(body).not.toContain(SIBLING_TITLE);
    expect(body).not.toContain(FOREIGN_TITLE);
    expect(body).toContain(BOUND_TITLE);

    const unbound = rows.find((r) => r.id === seeded.unboundConsentId)!;
    expect(unbound.linkedRecommendationId).toBeNull();
    expect(unbound.boundChange).toBeNull();

    // The single read agrees with the list on every row.
    const siblingRead = await readConsent(stack, identity.guardian.token, seeded.siblingBoundConsentId);
    expect(siblingRead.row.boundChange).toBeNull();
    expect(siblingRead.body).not.toContain(SIBLING_TITLE);
    const foreignRead = await readConsent(stack, identity.guardian.token, seeded.foreignBoundConsentId);
    expect(foreignRead.row.boundChange).toBeNull();
    expect(foreignRead.body).not.toContain(FOREIGN_TITLE);
    const unboundRead = await readConsent(stack, identity.guardian.token, seeded.unboundConsentId);
    expect(unboundRead.row.boundChange).toBeNull();
  }, 60_000);

  it("reads the single consent with the same boundChange the list carries", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const listed = rows.find((r) => r.id === seeded.boundConsentId)!;
    const { row } = await readConsent(stack, identity.guardian.token, seeded.boundConsentId);
    expect(row.id).toBe(seeded.boundConsentId);
    expect(row.boundChange).toEqual(listed.boundChange);
    expect(row.boundChange!.patches).toEqual(PATCHES);
    expect(row.boundChange!.baseVersionNumber).toBe(1);
  }, 60_000);
});

describe("consent decisions answer with the same row shape the reads carry (guardian)", () => {
  it("returns boundChange on the grant response and on the revoke response — equal to what the list carried", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    const { rows } = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const listed = rows.find((r) => r.id === seeded.boundConsentId)!;
    expect(listed.boundChange).not.toBeNull();

    const granted = await stack.app.inject({
      method: "POST",
      url: `/api/iep/consents/${seeded.boundConsentId}/decision`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { decision: "granted" },
    });
    expect(granted.statusCode).toBe(200);
    const grantedRow = granted.json() as Record<string, unknown> & { boundChange: Record<string, unknown> | null };
    expect(grantedRow.id).toBe(seeded.boundConsentId);
    expect(grantedRow.state).toBe("granted");
    expect(typeof grantedRow.decidedAt).toBe("string");
    // Serialized after the saga re-trigger: the recommendation is still `open`
    // (nothing on this plan was decided by the team), and the response says so
    // with exactly the keys the reads declare — no evidence refs, no ids.
    expect(grantedRow.boundChange).toEqual(listed.boundChange);
    expect(Object.keys(grantedRow.boundChange!).sort()).toEqual(BOUND_CHANGE_KEYS);
    expect(grantedRow.boundChange!.state).toBe("open");
    expect(granted.body).toContain(BOUND_TITLE);
    expect(granted.body).not.toContain(EVIDENCE[0]!.evidenceId);

    const revoked = await stack.app.inject({
      method: "POST",
      url: `/api/iep/consents/${seeded.boundConsentId}/revoke`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { reason: "I want to discuss the new target with the team first." },
    });
    expect(revoked.statusCode).toBe(200);
    const revokedRow = revoked.json() as Record<string, unknown> & { boundChange: Record<string, unknown> | null };
    expect(revokedRow.id).toBe(seeded.boundConsentId);
    expect(revokedRow.state).toBe("revoked");
    expect(revokedRow.revocationReason).toBe("I want to discuss the new target with the team first.");
    expect(revokedRow.boundChange).toEqual(listed.boundChange);

    // The list agrees with both responses afterwards.
    const after = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const afterRow = after.rows.find((r) => r.id === seeded.boundConsentId)!;
    expect(afterRow.state).toBe("revoked");
    expect(afterRow.boundChange).toEqual(listed.boundChange);
  }, 60_000);

  it("keeps boundChange null on the decision response for a foreign link and for an unbound consent", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    const sibling = await stack.app.inject({
      method: "POST",
      url: `/api/iep/consents/${seeded.siblingBoundConsentId}/decision`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { decision: "declined" },
    });
    expect(sibling.statusCode).toBe(200);
    const siblingRow = sibling.json() as Record<string, unknown> & { boundChange: Record<string, unknown> | null };
    expect(siblingRow.state).toBe("declined");
    expect(siblingRow.boundChange).toBeNull();
    expect(sibling.body).not.toContain(SIBLING_TITLE);

    const unbound = await stack.app.inject({
      method: "POST",
      url: `/api/iep/consents/${seeded.unboundConsentId}/decision`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { decision: "declined" },
    });
    expect(unbound.statusCode).toBe(200);
    const unboundRow = unbound.json() as Record<string, unknown> & { boundChange: Record<string, unknown> | null };
    expect(unboundRow.state).toBe("declined");
    expect(unboundRow.linkedRecommendationId).toBeNull();
    expect(unboundRow.boundChange).toBeNull();
  }, 60_000);
});

describe("consent reads carry the bound change (staff)", () => {
  it("gives the case manager the same shape the guardian receives, on both routes", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const seeded = await seedAll(stack);
    const { identity } = seeded;

    const guardian = await listConsents(stack, identity.guardian.token, identity.learnerId);
    const staff = await listConsents(stack, identity.caseManager.token, identity.learnerId);
    const guardianBound = guardian.rows.find((r) => r.id === seeded.boundConsentId)!;
    const staffBound = staff.rows.find((r) => r.id === seeded.boundConsentId)!;
    expect(staffBound.boundChange).toEqual(guardianBound.boundChange);
    expect(Object.keys(staffBound.boundChange!).sort()).toEqual(BOUND_CHANGE_KEYS);
    // Staff get no wider a view through the consent wire than the family does:
    // the same learner check applies, and the recommendation routes remain
    // the staff read for anything more.
    expect(staff.rows.find((r) => r.id === seeded.siblingBoundConsentId)!.boundChange).toBeNull();
    expect(staff.rows.find((r) => r.id === seeded.foreignBoundConsentId)!.boundChange).toBeNull();
    expect(staff.body).not.toContain(SIBLING_TITLE);
    expect(staff.body).not.toContain(FOREIGN_TITLE);

    const staffRead = await readConsent(stack, identity.caseManager.token, seeded.boundConsentId);
    expect(staffRead.row.boundChange).toEqual(guardianBound.boundChange);
  }, 60_000);
});
