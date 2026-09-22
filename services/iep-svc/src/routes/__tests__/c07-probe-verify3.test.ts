/**
 * C07 verification round 3 — adversarial probes against the MOUNTED routes
 * on real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset).
 *
 *   R1. APPLY-time staleness for `initial_services`: a consent bound to plan
 *       + draft version (content pinned, 0289), GRANTED, then the draft is
 *       edited in place (content drifts). The wire reports the consent's own
 *       binding as `stale` and a grant on it would be refused — the
 *       activation (the apply step of THIS consent) must not clear
 *       FB-CONSENT-SERVICES on it. Control: the same version-bound consent
 *       without the drift activates (200).
 *   R2. The cited consent-establishing signature must be about the EXACT
 *       content the consent pins: a valid guardian signature captured on the
 *       SAME version at an EARLIER content hash (draft edited after signing;
 *       edits do not void signatures) must not establish a consent pinned to
 *       the later content.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  spedAssessmentParticipation,
  spedConsents,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedOutbox,
  spedPlacements,
  spedPresentLevels,
  spedServicePrescriptions,
  spedSignatures,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: auth(token), payload });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

/** Same activatable fixture as consents-apply-time.test.ts, WITHOUT the consent (the probes request it themselves). */
async function seedActivatableDraft(s: TestStack): Promise<{ identity: SeededIdentity; planId: string; versionId: string; contentHash: string }> {
  const identity = await seedIdentity(s.db, { app: s.app });
  const planId = identity.planId!;
  const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId, versionId, createdBy: identity.caseManager.id, source: "human_entry" as const };
  const today = new Date().toISOString().slice(0, 10);

  await s.db.insert(spedPresentLevels).values({ ...scope, area: "reading", narrative: "Reads connected text at a third-grade level; decoding demands limit access to grade-level text without support." });
  const [goal] = await s.db
    .insert(spedGoals)
    .values({ ...scope, statement: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baselineStatement: "40 wcpm on grade-level passages.", targetStatement: "90 wcpm on grade-level passages." })
    .returning({ id: spedGoals.id });
  const [measurement] = await s.db
    .insert(spedMeasurementPlans)
    .values({ ...scope, goalId: goal!.id, instrument: "Curriculum-based oral reading fluency probe", metricType: "rate", unit: "words correct per minute", direction: "increase", baselineValue: 40, baselineAsOf: today, targetValue: 90, targetBy: today, decisionRuleKind: "trend_line", cadencePeriod: "week", cadencePerPeriod: 1, responsibleCollectorRole: "special_education_teacher", minimumObservations: 3, effectiveStart: today })
    .returning({ id: spedMeasurementPlans.id });
  await s.db.update(spedGoals).set({ measurementPlanId: measurement!.id }).where(eq(spedGoals.id, goal!.id));
  await s.db.insert(spedImplementationResponsibilities).values({ ...scope, personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "goal_measure", subjectId: goal!.id, subjectSummary: "Collect the weekly oral reading fluency probe.", state: "pending_ack", assignedBy: identity.caseManager.id, assignedAt: new Date() });
  await s.db.insert(spedServicePrescriptions).values({ ...scope, serviceType: "Specially designed reading instruction", category: "special_education", providerRole: "special_education_teacher", providerId: identity.provider.id, frequencyCount: 3, frequencyPeriod: "week", sessionMinutes: 30, location: "resource room", groupSize: "small_group", startDate: today, endDate: today });
  await s.db.insert(spedPlacements).values({ ...scope, placementDescription: "General education classroom with resource-room reading instruction.", lreStatement: "Educated with nondisabled peers except during reading instruction.", nonparticipationExplanation: "Removed for 90 minutes per week of specially designed reading instruction." });
  await s.db.insert(spedAssessmentParticipation).values({ ...scope, assessmentProgram: "State ELA assessment", participation: "standard_with_accommodations" });
  const contentHash = await stampContentHash(s, versionId);

  const learnerScope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.caseManager.id, source: "human_entry" as const };
  const [meeting] = await s.db.insert(spedMeetings).values({ ...learnerScope, planId, meetingType: "initial_iep", purpose: "Initial IEP meeting", timezone: "UTC", status: "held" }).returning({ id: spedMeetings.id });
  for (const displayRole of ["parent_guardian", "general_education_teacher", "special_education_teacher", "lea_representative"]) {
    await s.db.insert(spedMeetingParticipants).values({ ...learnerScope, meetingId: meeting!.id, displayRole, required: true, attendance: "attended" });
  }
  await staffApprovalSignature(s, identity, planId, versionId, contentHash);
  await s.db.update(spedIepPlans).set({ lifecycleState: "approved" }).where(eq(spedIepPlans.id, planId));
  return { identity, planId, versionId, contentHash };
}

async function stampContentHash(s: TestStack, versionId: string): Promise<string> {
  const contentHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, versionId));
  return contentHash;
}

/** An in-place draft edit exactly as routes/version-sections.ts leaves it: a new typed row + the version's content hash recomputed. */
async function driftDraftContent(s: TestStack, identity: SeededIdentity, planId: string, versionId: string): Promise<string> {
  await s.db.insert(spedPresentLevels).values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId, versionId, createdBy: identity.caseManager.id, source: "human_entry", area: "mathematics", narrative: "Added after the family granted consent: computes multi-digit sums with regrouping errors." });
  return stampContentHash(s, versionId);
}

async function staffApprovalSignature(s: TestStack, identity: SeededIdentity, planId: string, versionId: string, versionHash: string): Promise<void> {
  await s.db.insert(spedSignatures).values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.caseManager.id, source: "human_entry", planId, versionId, versionHash, signerPersonId: identity.caseManager.id, signerRole: "case_manager", authorityBasis: "sped_team_memberships:test", intent: "approval", consentEstablishing: false, signedText: "I approve this IEP as written.", signatureKind: "typed", typedName: "Test Case Manager", signedAt: new Date(), validity: "valid" });
}

async function planSnapshot(s: TestStack, planId: string, versionId: string) {
  const [plan] = await s.db.select({ lifecycleState: spedIepPlans.lifecycleState, activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  const [version] = await s.db.select({ state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
  const activated = (await s.db.select().from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_VERSION_ACTIVATED))).filter((r) => ((r.envelope as { payload?: { planId?: string } }).payload ?? {}).planId === planId).length;
  return { lifecycleState: plan!.lifecycleState, activeVersionId: plan!.activeVersionId, versionState: version!.state, activatedEvents: activated };
}

describe("C07 probe (verify 3) — the apply step honours the consent's own staleness verdict", () => {
  it("R1 control: a version-bound initial_services consent whose pinned content is unchanged activates through the route", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatableDraft(s);
    const consentId = await requestConsent(s, f.identity.caseManager.token, f.identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId: f.planId, versionId: f.versionId });
    const granted = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(f.identity.guardian.token), payload: { decision: "granted" } });
    expect(granted.statusCode, granted.body).toBe(200);
    expect(granted.json().binding).toMatchObject({ planId: f.planId, versionId: f.versionId, state: "waiting" });
    const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().canActivate, JSON.stringify(res.json().checks?.filter((c: { passed: boolean }) => !c.passed))).toBe(true);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "active", activeVersionId: f.versionId, versionState: "active", activatedEvents: 1 });
  }, 90_000);

  it("R1: the draft edited AFTER the family granted a version-bound initial_services consent — the wire says the binding is stale; the activation must not apply the plan on it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatableDraft(s);
    const consentId = await requestConsent(s, f.identity.caseManager.token, f.identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId: f.planId, versionId: f.versionId });
    const granted = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(f.identity.guardian.token), payload: { decision: "granted" } });
    expect(granted.statusCode, granted.body).toBe(200);
    const [pinned] = await s.db.select({ pin: spedConsents.versionContentHash }).from(spedConsents).where(eq(spedConsents.id, consentId));
    expect(pinned!.pin).toBe(f.contentHash);

    // Staff edit the draft after the grant, then re-sign the new content
    // (so WAVE1-SIGNATURES-VALID and WAVE1-CONTENT-HASH-INTEGRITY still pass —
    // the ONLY thing left to stop the activation is the consent binding).
    const drifted = await driftDraftContent(s, f.identity, f.planId, f.versionId);
    expect(drifted).not.toBe(f.contentHash);
    await staffApprovalSignature(s, f.identity, f.planId, f.versionId, drifted);

    // The server's own verdict on this consent: stale (the guardian's surface shows it; a grant would be refused).
    const read = await s.app.inject({ method: "GET", url: `/api/iep/consents/${consentId}`, headers: auth(f.identity.guardian.token) });
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json().binding).toMatchObject({ planId: f.planId, versionId: f.versionId, state: "stale" });

    const dry = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: { dryRun: true } });
    expect(dry.statusCode, dry.body).toBe(200);
    const consentCheck = (dry.json().checks as { ruleId: string; passed: boolean }[]).find((c) => c.ruleId === "FB-CONSENT-SERVICES");
    const otherFailures = (dry.json().checks as { ruleId: string; passed: boolean; severity: string }[]).filter((c) => c.ruleId !== "FB-CONSENT-SERVICES" && c.severity === "blocking" && !c.passed);
    expect(otherFailures, "fixture must be otherwise activatable").toEqual([]);

    const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    const after = await planSnapshot(s, f.planId, f.versionId);
    // Requirement: the plan is NOT activated on a consent whose binding the server itself reports as stale.
    expect({ consentCheckPassed: consentCheck?.passed, status: res.statusCode, after }).toEqual({
      consentCheckPassed: false,
      status: expect.not.stringMatching(/^200$/),
      after: { lifecycleState: "approved", activeVersionId: null, versionState: "draft", activatedEvents: 0 },
    });
  }, 90_000);
});

describe("C07 probe (verify 3) — a cited signature establishes consent only for the exact content the consent pins", () => {
  it("R2: a valid guardian consent-establishing signature on the SAME version at an EARLIER content hash cannot establish a consent pinned to the edited content", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
    const [v0] = await s.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));

    // The guardian signs the draft (consent-establishing, valid) at content H0.
    const [signature] = await s.db
      .insert(spedSignatures)
      .values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.guardian.id, source: "human_entry", planId, versionId, versionHash: v0!.contentHash, signerPersonId: identity.guardian.id, signerRole: "parent_guardian", authorityBasis: "verified guardian relationship", intent: "consent", consentEstablishing: true, signedText: "I give my informed consent to the services described in this document.", signatureKind: "typed", typedName: "Test Guardian", signedAt: new Date(), validity: "valid" })
      .returning({ id: spedSignatures.id });

    // Staff edit the draft AFTER the signature (edits do not void signatures); the consent is then requested and pins the NEW content.
    const h1 = await driftDraftContent(s, identity, planId, versionId);
    expect(h1).not.toBe(v0!.contentHash);
    const consentId = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId, versionId });
    const [pinned] = await s.db.select({ pin: spedConsents.versionContentHash }).from(spedConsents).where(eq(spedConsents.id, consentId));
    expect(pinned!.pin).toBe(h1);
    const [sigNow] = await s.db.select({ validity: spedSignatures.validity, versionHash: spedSignatures.versionHash }).from(spedSignatures).where(eq(spedSignatures.id, signature!.id));
    expect(sigNow).toEqual({ validity: "valid", versionHash: v0!.contentHash });

    const decided = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted", linkedSignatureId: signature!.id } });
    const [row] = await s.db.select({ state: spedConsents.state, linkedSignatureId: spedConsents.linkedSignatureId }).from(spedConsents).where(eq(spedConsents.id, consentId));
    // Requirement: the signature is about H0, the consent about H1 — refused, nothing written.
    expect({ status: decided.statusCode, state: row!.state, linkedSignatureId: row!.linkedSignatureId }).toEqual({ status: 400, state: "pending", linkedSignatureId: null });
  }, 60_000);
});
