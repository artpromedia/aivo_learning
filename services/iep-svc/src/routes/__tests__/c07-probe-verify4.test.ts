/**
 * C07 verification round 4 — adversarial probes against the MOUNTED routes
 * on real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset).
 *
 *   R1. APPLY-time content pin is check-and-act only if the version row is
 *       held: the activation transaction re-reads the plan's own consents
 *       `FOR SHARE` and compares the consent's pin (0289) with the bound
 *       version's `content_hash` — but it never locks the version row before
 *       that read. An in-place draft edit that is IN FLIGHT (its UPDATE of
 *       `content_hash` uncommitted) is invisible to the re-check, blocks the
 *       activation's later `UPDATE sped_iep_versions SET state='active'`,
 *       commits, and the activation then proceeds: the plan goes active on
 *       content the family never consented to (pin ≠ active hash; the wire
 *       reads the consent `stale` on an ACTIVE plan; no valid signature for
 *       the active content either).
 *       Control: the same edit COMMITTED between the gate and the transaction
 *       is seen by the fix-4 re-check (409 `consent_changed`).
 *   R2. Lock order, signature leg: the apply saga writes consent (FOR SHARE)
 *       → `voidOpenSignaturesForPlan` (UPDATE sped_signatures, material) →
 *       base version → plan; the decision route reads the cited signature
 *       `FOR SHARE` AFTER the version and plan rows. Granting Y (saga applies,
 *       voids the plan's signatures) while granting X bound to the same base
 *       with `linkedSignatureId` = a guardian signature on that plan/version
 *       → deadlock (decision 500, or a durable `failed` saga).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  spedApplySagas,
  spedAssessmentParticipation,
  spedConsents,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedNotices,
  spedOutbox,
  spedPlacements,
  spedPresentLevels,
  spedPriorWrittenNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  spedServicePrescriptions,
  spedSignatures,
  spedTeamMemberships,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { computeRequiredChain } from "../../domain/recommendations.js";
import { createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const PROBE_LOCK_KEY = 20260921;

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: auth(token), payload });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

async function waitFor(s: TestStack, predicate: () => Promise<boolean>, label: string): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for: ${label}`);
}

/**
 * Backends blocked on a heavyweight lock in THIS test's database.
 * pg_stat_activity is cluster-wide: without the datname scope a lock wait in
 * any other database on the same server (another suite's advisory migration
 * lock, a concurrent run against a sibling scratch DB) satisfies the wait and
 * the probe then races ahead of its own request.
 */
async function countWaiting(s: TestStack, where: string): Promise<number> {
  const rows = await s.db.execute(sql.raw(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND ${where}`));
  return Number((rows as unknown as { n: number }[])[0]?.n ?? 0);
}

/* --------------------------- activatable fixture --------------------------- */

async function stampContentHash(s: TestStack, versionId: string): Promise<string> {
  const contentHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, versionId));
  return contentHash;
}

async function staffApprovalSignature(s: TestStack, identity: SeededIdentity, planId: string, versionId: string, versionHash: string): Promise<void> {
  await s.db.insert(spedSignatures).values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.caseManager.id, source: "human_entry", planId, versionId, versionHash, signerPersonId: identity.caseManager.id, signerRole: "case_manager", authorityBasis: "sped_team_memberships:test", intent: "approval", consentEstablishing: false, signedText: "I approve this IEP as written.", signatureKind: "typed", typedName: "Test Case Manager", signedAt: new Date(), validity: "valid" });
}

/** Same activatable fixture as c07-probe-verify3.test.ts, without the consent. */
async function seedActivatableDraft(s: TestStack): Promise<{ identity: SeededIdentity; planId: string; versionId: string; contentHash: string }> {
  const identity = await seedIdentity(s.db, { app: s.app });
  const planId = identity.planId!;
  const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId, versionId, createdBy: identity.caseManager.id, source: "human_entry" as const };
  const today = new Date().toISOString().slice(0, 10);
  await s.db.insert(spedPresentLevels).values({ ...scope, area: "reading", narrative: "Reads connected text at a third-grade level; decoding demands limit access to grade-level text without support." });
  const [goal] = await s.db.insert(spedGoals).values({ ...scope, statement: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baselineStatement: "40 wcpm on grade-level passages.", targetStatement: "90 wcpm on grade-level passages." }).returning({ id: spedGoals.id });
  const [measurement] = await s.db.insert(spedMeasurementPlans).values({ ...scope, goalId: goal!.id, instrument: "Curriculum-based oral reading fluency probe", metricType: "rate", unit: "words correct per minute", direction: "increase", baselineValue: 40, baselineAsOf: today, targetValue: 90, targetBy: today, decisionRuleKind: "trend_line", cadencePeriod: "week", cadencePerPeriod: 1, responsibleCollectorRole: "special_education_teacher", minimumObservations: 3, effectiveStart: today }).returning({ id: spedMeasurementPlans.id });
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

async function planSnapshot(s: TestStack, planId: string, versionId: string) {
  const [plan] = await s.db.select({ lifecycleState: spedIepPlans.lifecycleState, activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  const [version] = await s.db.select({ state: spedIepVersions.state, contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
  const activated = (await s.db.select().from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_VERSION_ACTIVATED))).filter((r) => ((r.envelope as { payload?: { planId?: string } }).payload ?? {}).planId === planId).length;
  return { lifecycleState: plan!.lifecycleState, activeVersionId: plan!.activeVersionId, versionState: version!.state, versionHash: version!.contentHash, activatedEvents: activated };
}

/** Exactly what routes/version-sections.ts does in ONE transaction: insert a typed row, recompute + UPDATE the version's content hash. Held open until released. */
function holdDraftEdit(s: TestStack, identity: SeededIdentity, planId: string, versionId: string) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let editApplied!: (hash: string) => void;
  const applied = new Promise<string>((resolve) => (editApplied = resolve));
  const tx = s.db.transaction(async (tx) => {
    await tx.insert(spedPresentLevels).values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId, versionId, createdBy: identity.caseManager.id, source: "human_entry", area: "mathematics", narrative: "Edited while the activation was in flight: computes multi-digit sums with regrouping errors." });
    const hash = await computeVersionContentHash(tx, versionId);
    await tx.update(spedIepVersions).set({ contentHash: hash }).where(eq(spedIepVersions.id, versionId));
    editApplied(hash);
    await held;
  });
  return { applied, release: async () => { release(); await tx; } };
}

describe("C07 probe (verify 4) — the apply step's content pin is check-and-act only when the version row is held", () => {
  it("R1 control: a draft edit COMMITTED between the gate and the activation transaction is seen by the in-transaction re-check (409 consent_changed)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatableDraft(s);
    const consentId = await requestConsent(s, f.identity.caseManager.token, f.identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId: f.planId, versionId: f.versionId });
    const granted = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(f.identity.guardian.token), payload: { decision: "granted" } });
    expect(granted.statusCode, granted.body).toBe(200);

    // Hold the activation right after its gate evaluation (it writes sped_compliance_results before its transaction).
    let releaseGate!: () => void;
    const heldGate = new Promise<void>((resolve) => (releaseGate = resolve));
    let gateTaken!: (pid: number) => void;
    const gateLocked = new Promise<number>((resolve) => (gateTaken = resolve));
    const gate = s.db.transaction(async (tx) => {
      await tx.execute(sql.raw(`LOCK TABLE "sped_compliance_results" IN EXCLUSIVE MODE`));
      const pidRows = await tx.execute(sql`SELECT pg_backend_pid()::int AS pid`);
      gateTaken(Number((pidRows as unknown as { pid: number }[])[0]!.pid));
      await heldGate;
    });
    const gatePid = await gateLocked;
    const activation = s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    // Keyed on the holder's pid, not the statement text alone: a compliance
    // write from any other session must not stand in for THIS activation
    // having finished its gate evaluation (it then evaluates the gate AFTER
    // the edit below, is blocked by it, and answers 200 canActivate:false —
    // the ordering this control exists to exclude).
    await waitFor(s, async () => (await countWaiting(s, `${gatePid} = ANY(pg_blocking_pids(pid)) AND query ILIKE '%sped_compliance_results%'`)) > 0, "activation blocked after its gate evaluation");

    // The edit COMMITS while the activation is held (and the new content is re-signed so only the consent binding can stop it).
    const edit = holdDraftEdit(s, f.identity, f.planId, f.versionId);
    const drifted = await edit.applied;
    await edit.release();
    await staffApprovalSignature(s, f.identity, f.planId, f.versionId, drifted);

    releaseGate();
    await gate;
    const res = await activation;
    expect({ status: res.statusCode, code: res.json().code, reason: res.json().reason, after: await planSnapshot(s, f.planId, f.versionId) }).toEqual({
      status: 409,
      code: "conflict",
      reason: "consent_changed",
      after: { lifecycleState: "approved", activeVersionId: null, versionState: "draft", versionHash: drifted, activatedEvents: 0 },
    });
  }, 90_000);

  it("R1: a draft edit IN FLIGHT during the activation transaction (uncommitted UPDATE of the version's content hash) must not let the plan activate on content the family did not consent to", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatableDraft(s);
    const consentId = await requestConsent(s, f.identity.caseManager.token, f.identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId: f.planId, versionId: f.versionId });
    const granted = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(f.identity.guardian.token), payload: { decision: "granted" } });
    expect(granted.statusCode, granted.body).toBe(200);
    const [pinned] = await s.db.select({ pin: spedConsents.versionContentHash }).from(spedConsents).where(eq(spedConsents.id, consentId));
    expect(pinned!.pin).toBe(f.contentHash);

    // The edit is in flight FIRST (its UPDATE on the version row uncommitted), then the activation runs.
    const edit = holdDraftEdit(s, f.identity, f.planId, f.versionId);
    const drifted = await edit.applied;
    expect(drifted).not.toBe(f.contentHash);
    const activation = s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    // The gate + the in-transaction consent re-check both read the OLD committed hash (= the pin); the activation
    // then blocks on the version row when it flips it to active.
    // Fix 5: the activation now takes the version row `SELECT … FOR UPDATE` right after its consent re-check (consent →
    // version → plan), so it blocks THERE on the in-flight edit — before it could flip the row to active; the unfixed
    // code blocked only on its `UPDATE … SET state = 'active'`. Either statement is the same wait on the same row.
    await waitFor(s, async () => (await countWaiting(s, `(query ILIKE 'update "sped_iep_versions"%' OR (query ILIKE 'select%from "sped_iep_versions"%' AND query ILIKE '%for update%'))`)) > 0, "activation blocked on the version row it is about to activate");
    expect(await planSnapshot(s, f.planId, f.versionId)).toMatchObject({ lifecycleState: "approved", versionState: "draft", versionHash: f.contentHash, activatedEvents: 0 });
    await edit.release();
    const res = await activation;
    const after = await planSnapshot(s, f.planId, f.versionId);
    const read = await s.app.inject({ method: "GET", url: `/api/iep/consents/${consentId}`, headers: auth(f.identity.guardian.token) });
    const signatures = await s.db.select({ versionHash: spedSignatures.versionHash, validity: spedSignatures.validity }).from(spedSignatures).where(eq(spedSignatures.versionId, f.versionId));
    const observed = {
      status: res.statusCode,
      activated: after.lifecycleState === "active",
      activeContentEqualsPin: after.versionHash === pinned!.pin,
      wireBinding: read.json().binding?.state,
      validSignatureForActiveContent: signatures.some((sig) => sig.validity === "valid" && sig.versionHash === after.versionHash),
      after,
    };
    // Requirement: the plan is NOT activated on content ≠ the pinned content (409, plan approved, draft still a draft).
    expect(observed).toEqual({
      status: 409,
      activated: false,
      activeContentEqualsPin: false,
      wireBinding: "stale",
      validSignatureForActiveContent: false,
      after: { lifecycleState: "approved", activeVersionId: null, versionState: "draft", versionHash: drifted, activatedEvents: 0 },
    });
  }, 90_000);
});

/* ------------------------------ lock order, R2 ----------------------------- */

/** Same fixture as c07-probe-verify3-deadlock.test.ts: a decided MATERIAL recommendation, chain lacking only the parent consent, no re-signers. */
async function seedApplyReadyRecommendation(s: TestStack, identity: SeededIdentity) {
  const planId = identity.planId!;
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId };
  await s.db.update(spedTeamMemberships).set({ signatureRequired: false }).where(eq(spedTeamMemberships.planId, planId));
  const versionId = crypto.randomUUID();
  await s.db.insert(spedIepVersions).values({ ...scope, id: versionId, planId, versionNumber: 1, state: "active", contentHash: "pending", reason: "initial", activatedAt: new Date(), createdBy: identity.caseManager.id, source: "human_entry" });
  const baseHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash: baseHash }).where(eq(spedIepVersions.id, versionId));
  await s.db.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, planId));
  const [recommendation] = await s.db
    .insert(spedRecommendations)
    .values({
      ...scope,
      planId,
      baseVersionId: versionId,
      baseVersionHash: baseHash,
      origin: "team_member",
      title: "Amend supports",
      rationale: "Recent evidence supports it",
      evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
      sufficiency: "Sufficient evidence per the case manager's review.",
      materiality: "material",
      // A modification, not an accommodation: activation (`lib/activation.ts`) refuses an amendment whose
      // new accommodation has no implementer assigned, and this fixture exercises the apply path, not duty assignment.
      patches: [{ kind: "add_modification", modification: { name: "Shortened assignments", description: "Seat near the front of the room.", curriculumImpact: "Reduced item count; same standards.", settings: ["general education classroom"], evidence: [] } }],
      impact: "Environmental accommodation.",
      requiredChain: computeRequiredChain("material", { staffApproved: false, meetingHeldOrWrittenAgreement: false, priorWrittenNoticeIssued: false, parentConsentGranted: false, signaturesComplete: false, parentNotified: false }),
      state: "decided",
      idempotencyKey: crypto.randomUUID(),
      createdBy: identity.caseManager.id,
    })
    .returning();
  await s.db.insert(spedRecommendationDecisions).values({ ...scope, recommendationId: recommendation!.id, outcome: "approved", decidedBy: identity.caseManager.id, decidedByRole: "case_manager", authorityBasis: "sped_team_memberships:test", reason: "Reasonable change.", decidedAt: new Date(), createdBy: identity.caseManager.id });
  const [pwnNotice] = await s.db.insert(spedNotices).values({ ...scope, planId, noticeType: "prior_written_notice", linkedRecommendationId: recommendation!.id, deliveryState: "issued", issuedAt: new Date(), createdBy: identity.caseManager.id }).returning();
  await s.db.insert(spedPriorWrittenNotices).values({ ...scope, noticeId: pwnNotice!.id, planId, linkedRecommendationId: recommendation!.id, actionKind: "proposed", actionDescription: "Add an accommodation", explanation: "Evidence supports the change.", proceduralSafeguardsStatement: "Safeguards were provided.", issuingAgency: "Test District", authorId: identity.caseManager.id, createdBy: identity.caseManager.id });
  await s.db.insert(spedMeetings).values({ ...scope, planId, meetingType: "amendment", purpose: "Amendment discussion", timezone: "UTC", status: "held", linkedRecommendationId: recommendation!.id, createdBy: identity.caseManager.id });
  const [consent] = await s.db
    .insert(spedConsents)
    .values({ ...scope, planId, versionId, versionContentHash: baseHash, linkedRecommendationId: recommendation!.id, kind: "amendment", state: "pending", consentText: "We consent to the described amendment.", requestedAt: new Date(), requestedBy: identity.caseManager.id, createdBy: identity.caseManager.id })
    .returning({ id: spedConsents.id });
  return { planId, versionId, baseHash, recommendationId: recommendation!.id, consentId: consent!.id };
}

describe("C07 probe (verify 4) — the decision route and the apply saga take the signature row in a consistent order", () => {
  it("R2: granting Y (saga applies and voids the plan's signatures) concurrently with granting X citing a guardian signature on the same plan/version must not deadlock (no 500, no durable failed saga)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const f = await seedApplyReadyRecommendation(s, identity);

    // A valid, consent-establishing guardian signature S on plan P / base version B at the base hash (what a decision may cite).
    const [sig] = await s.db
      .insert(spedSignatures)
      .values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.guardian.id, source: "human_entry", planId: f.planId, versionId: f.versionId, versionHash: f.baseHash, signerPersonId: identity.guardian.id, signerRole: "parent_guardian", authorityBasis: "verified guardian relationship", intent: "consent", consentEstablishing: true, signedText: "I give my informed consent to the change described in this document.", signatureKind: "typed", typedName: "Test Guardian", signedAt: new Date(), validity: "valid" })
      .returning({ id: spedSignatures.id });

    // Consent X: a human-authored amendment request of the same learner bound to P / B (pin = base hash, like S).
    const requestedX = await s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/consents`, headers: auth(identity.caseManager.token), payload: { kind: "amendment", consentText: "Consent to a human-authored amendment of the current version.", planId: f.planId, versionId: f.versionId } });
    expect(requestedX.statusCode, requestedX.body).toBe(201);
    const consentX = requestedX.json().id as string;

    // Temporary trigger: the saga's `UPDATE sped_signatures SET validity='voided'` on S blocks on an advisory lock this test holds
    // — i.e. the saga is held AFTER it took S's row (create_amendment) and BEFORE it touches the base version / plan (activateVersion).
    await s.db.execute(sql.raw(`CREATE OR REPLACE FUNCTION c07_probe4_block_${PROBE_LOCK_KEY}() RETURNS trigger AS $$ BEGIN PERFORM pg_advisory_xact_lock(${PROBE_LOCK_KEY}); RETURN NEW; END $$ LANGUAGE plpgsql`));
    await s.db.execute(sql.raw(`CREATE TRIGGER c07_probe4_block_trg AFTER UPDATE OF validity ON sped_signatures FOR EACH ROW WHEN (NEW.validity = 'voided' AND NEW.id = '${sig!.id}'::uuid) EXECUTE FUNCTION c07_probe4_block_${PROBE_LOCK_KEY}()`));
    let releaseHold!: () => void;
    const held = new Promise<void>((resolve) => (releaseHold = resolve));
    let lockTaken!: () => void;
    const locked = new Promise<void>((resolve) => (lockTaken = resolve));
    const holder = s.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${PROBE_LOCK_KEY})`);
      lockTaken();
      await held;
    });
    await locked;

    let outcome: Record<string, unknown> = {};
    try {
      const grantY = s.app.inject({ method: "POST", url: `/api/iep/consents/${f.consentId}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted" } });
      await waitFor(s, async () => (await countWaiting(s, `wait_event = 'advisory'`)) > 0, "saga blocked right after voiding the plan's signatures");

      // Grant X citing S: consent X FOR UPDATE → base version B FOR SHARE → plan P FOR SHARE → signature S FOR SHARE (waits on the saga's row lock on S).
      const grantX = s.app.inject({ method: "POST", url: `/api/iep/consents/${consentX}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted", linkedSignatureId: sig!.id } });
      await waitFor(s, async () => (await countWaiting(s, `wait_event IN ('transactionid','tuple') AND query ILIKE '%sped_signatures%' AND query ILIKE '%share%'`)) > 0, "decision on X blocked on the signature row");

      // Release the saga: it now UPDATEs base version B, which the decision on X holds FOR SHARE → cycle.
      releaseHold();
      await holder;
      const [resY, resX] = await Promise.all([grantY, grantX]);
      const [rec] = await s.db.select({ state: spedRecommendations.state }).from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendationId));
      const sagas = await s.db.select({ state: spedApplySagas.state, error: spedApplySagas.error }).from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendationId));
      const [rowX] = await s.db.select({ state: spedConsents.state, linkedSignatureId: spedConsents.linkedSignatureId }).from(spedConsents).where(eq(spedConsents.id, consentX));
      outcome = {
        grantY: resY.statusCode,
        grantX: resX.statusCode,
        grantXAnswered: resX.statusCode === 200 || resX.statusCode === 400 || resX.statusCode === 409,
        grantXBody: resX.statusCode >= 500 ? resX.body : undefined,
        recommendation: rec!.state,
        sagas: sagas.map((r) => ({ state: r.state, deadlock: /deadlock/i.test(r.error ?? "") })),
        consentX: rowX!.state,
        consentXCites: rowX!.linkedSignatureId,
      };
    } finally {
      releaseHold();
      await holder.catch(() => undefined);
      await s.db.execute(sql.raw(`DROP TRIGGER IF EXISTS c07_probe4_block_trg ON sped_signatures`));
      await s.db.execute(sql.raw(`DROP FUNCTION IF EXISTS c07_probe4_block_${PROBE_LOCK_KEY}()`));
    }
    // Requirement: no deadlock — the saga applied (Y granted, recommendation applied, one completed saga) and the decision on X
    // was answered cleanly (200, or 400 `linked-signature-voided` / 409 stale once the saga committed) — never a 500, never a
    // durable `failed` saga bound to the decision.
    expect(outcome).toEqual({
      grantY: 200,
      grantX: expect.any(Number),
      grantXAnswered: true,
      grantXBody: undefined,
      recommendation: "applied",
      sagas: [{ state: "completed", deadlock: false }],
      consentX: expect.any(String),
      consentXCites: null,
    });
  }, 90_000);
});
