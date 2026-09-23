/**
 * C07 fix round 3 — APPLYING a consent-gated change is check-AND-act, on
 * the MOUNTED routes against real Postgres (`AIVO_TEST_DATABASE_URL`, skip
 * cleanly when unset). The recommendation saga probe (verifier R2) lives in
 * `c07-probe-verify2.test.ts`; pinned here:
 *
 *   activation — `POST /plans/:id/activate` on a plan whose latest draft
 *                passes EVERY gate check (content, meeting roles, signature,
 *                coverage, `initial_services` consent). The gate is
 *                evaluated before the activation transaction; a revoke that
 *                commits in between must be seen INSIDE the transaction
 *                (the plan's own consent rows are re-read `FOR SHARE` and
 *                the FB-CONSENT-* rules re-evaluated) — the plan is never
 *                activated on a revoked consent (409 `conflict`, nothing
 *                written). Control: the same fixture without the revoke
 *                activates (200), so the refusal is the consent re-check.
 *                The transaction then HOLDS the version row (`FOR UPDATE`)
 *                and requires the content hash the gate validated: an
 *                in-place draft edit still IN FLIGHT (uncommitted) makes
 *                the activation wait and refuse (409 `content_changed`,
 *                nothing written) instead of activating the plan on
 *                content nobody signed or consented to (C07 fix 5).
 *   resume     — a MATERIAL recommendation whose saga parked in
 *                `waiting_signatures` after the consent was granted; the
 *                family revokes; `POST /sagas/:id/resume` re-verifies the
 *                chain under the consent row lock before it could activate
 *                and answers 409 `required_chain_not_held` naming
 *                `parent_consent`; the saga stays parked, the amendment
 *                draft stays a draft. A fresh granted consent lets the
 *                resume proceed again (still waiting on the signature).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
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

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: auth(token), payload });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

async function decide(s: TestStack, token: string, consentId: string, decision: "granted" | "declined") {
  return s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(token), payload: { decision } });
}

async function revoke(s: TestStack, token: string, consentId: string) {
  return s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/revoke`, headers: auth(token), payload: { reason: "We withdraw our consent." } });
}

/** Wait until some backend is blocked on a heavyweight lock in a statement mentioning `table`. */
async function waitForLockWait(s: TestStack, table: string): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    const rows = await s.db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE ${"%" + table + "%"}`);
    if (Number((rows as unknown as { n: number }[])[0]?.n ?? 0) > 0) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

/**
 * Wait until some backend is blocked on a lock held by backend `pid` — THIS
 * fixture's own in-flight writer. Test files share one database and run in
 * parallel workers, so a wait keyed on the statement text alone can be
 * satisfied by another file's lock wait on the same table; the blocking pid
 * cannot.
 */
async function waitForBlockedBy(s: TestStack, pid: number): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    const rows = await s.db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`);
    if (Number((rows as unknown as { n: number }[])[0]?.n ?? 0) > 0) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

/** A transaction holding `LOCK TABLE <table> IN EXCLUSIVE MODE` until released — a stand-in for "the writer is mid-flight". */
async function holdTableLock(s: TestStack, table: string): Promise<{ release: () => Promise<void> }> {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let lockTaken!: () => void;
  const locked = new Promise<void>((resolve) => (lockTaken = resolve));
  const gate = s.db.transaction(async (tx) => {
    await tx.execute(sql.raw(`LOCK TABLE "${table}" IN EXCLUSIVE MODE`));
    lockTaken();
    await held;
  });
  await locked;
  return {
    release: async () => {
      release();
      await gate;
    },
  };
}

/* ------------------------------- activation -------------------------------- */

/**
 * A plan whose latest draft passes every activation check — present levels,
 * a measured goal (with its implementer), a special-education service line
 * with a named provider, LRE placement, assessment participation, a held
 * initial meeting attended by every required role, a valid signature on the
 * exact content hash, `approved` lifecycle — and a GRANTED `initial_services`
 * consent collected through the routes. The only thing that can then stop
 * the activation is the consent re-check inside its transaction.
 */
async function seedActivatablePlan(s: TestStack): Promise<{ identity: SeededIdentity; planId: string; versionId: string; consentId: string }> {
  const identity = await seedIdentity(s.db, { app: s.app });
  const planId = identity.planId!;
  const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  const scope = {
    tenantId: identity.tenantId,
    districtId: identity.tenantId,
    schoolId: identity.schoolId,
    learnerId: identity.learnerId,
    planId,
    versionId,
    createdBy: identity.caseManager.id,
    source: "human_entry" as const,
  };
  const today = new Date().toISOString().slice(0, 10);

  await s.db.insert(spedPresentLevels).values({ ...scope, area: "reading", narrative: "Reads connected text at a third-grade level; decoding demands limit access to grade-level text without support." });
  const [goal] = await s.db
    .insert(spedGoals)
    .values({ ...scope, statement: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baselineStatement: "40 wcpm on grade-level passages.", targetStatement: "90 wcpm on grade-level passages." })
    .returning({ id: spedGoals.id });
  const [measurement] = await s.db
    .insert(spedMeasurementPlans)
    .values({
      ...scope,
      goalId: goal!.id,
      instrument: "Curriculum-based oral reading fluency probe",
      metricType: "rate",
      unit: "words correct per minute",
      direction: "increase",
      baselineValue: 40,
      baselineAsOf: today,
      targetValue: 90,
      targetBy: today,
      decisionRuleKind: "trend_line",
      cadencePeriod: "week",
      cadencePerPeriod: 1,
      responsibleCollectorRole: "special_education_teacher",
      minimumObservations: 3,
      effectiveStart: today,
    })
    .returning({ id: spedMeasurementPlans.id });
  await s.db.update(spedGoals).set({ measurementPlanId: measurement!.id }).where(eq(spedGoals.id, goal!.id));
  await s.db.insert(spedImplementationResponsibilities).values({
    ...scope,
    personId: identity.teacher.id,
    staffRole: "general_education_teacher",
    subjectKind: "goal_measure",
    subjectId: goal!.id,
    subjectSummary: "Collect the weekly oral reading fluency probe.",
    state: "pending_ack",
    assignedBy: identity.caseManager.id,
    assignedAt: new Date(),
  });
  await s.db.insert(spedServicePrescriptions).values({
    ...scope,
    serviceType: "Specially designed reading instruction",
    category: "special_education",
    providerRole: "special_education_teacher",
    providerId: identity.provider.id,
    frequencyCount: 3,
    frequencyPeriod: "week",
    sessionMinutes: 30,
    location: "resource room",
    groupSize: "small_group",
    startDate: today,
    endDate: today,
  });
  await s.db.insert(spedPlacements).values({ ...scope, placementDescription: "General education classroom with resource-room reading instruction.", lreStatement: "Educated with nondisabled peers except during reading instruction.", nonparticipationExplanation: "Removed for 90 minutes per week of specially designed reading instruction." });
  await s.db.insert(spedAssessmentParticipation).values({ ...scope, assessmentProgram: "State ELA assessment", participation: "standard_with_accommodations" });

  const contentHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, versionId));

  const learnerScope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.caseManager.id, source: "human_entry" as const };
  const [meeting] = await s.db
    .insert(spedMeetings)
    .values({ ...learnerScope, planId, meetingType: "initial_iep", purpose: "Initial IEP meeting", timezone: "UTC", status: "held" })
    .returning({ id: spedMeetings.id });
  for (const displayRole of ["parent_guardian", "general_education_teacher", "special_education_teacher", "lea_representative"]) {
    await s.db.insert(spedMeetingParticipants).values({ ...learnerScope, meetingId: meeting!.id, displayRole, required: true, attendance: "attended" });
  }
  await s.db.insert(spedSignatures).values({
    ...learnerScope,
    planId,
    versionId,
    versionHash: contentHash,
    signerPersonId: identity.caseManager.id,
    signerRole: "case_manager",
    authorityBasis: "sped_team_memberships:test",
    intent: "approval",
    consentEstablishing: false,
    signedText: "I approve this IEP as written.",
    signatureKind: "typed",
    typedName: "Test Case Manager",
    signedAt: new Date(),
    validity: "valid",
  });
  await s.db.update(spedIepPlans).set({ lifecycleState: "approved" }).where(eq(spedIepPlans.id, planId));

  const consentId = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId });
  const granted = await decide(s, identity.guardian.token, consentId, "granted");
  expect(granted.statusCode, granted.body).toBe(200);
  return { identity, planId, versionId, consentId };
}

async function planSnapshot(s: TestStack, planId: string, versionId: string) {
  const [plan] = await s.db.select({ lifecycleState: spedIepPlans.lifecycleState, activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  const [version] = await s.db.select({ state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
  const activated = await s.db.select({ id: spedOutbox.id }).from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_VERSION_ACTIVATED));
  const activatedHere = activated.length > 0 ? (await s.db.select().from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_VERSION_ACTIVATED))).filter((r) => ((r.envelope as { payload?: { planId?: string } }).payload ?? {}).planId === planId).length : 0;
  return { lifecycleState: plan!.lifecycleState, activeVersionId: plan!.activeVersionId, versionState: version!.state, activatedEvents: activatedHere };
}

describe("activation applies the initial_services consent check-AND-act", () => {
  it("control: a plan passing every gate check activates through the route", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().canActivate, JSON.stringify(res.json().checks?.filter((c: { passed: boolean }) => !c.passed))).toBe(true);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "active", activeVersionId: f.versionId, versionState: "active", activatedEvents: 1 });
  }, 90_000);

  it("the gate judges a grant by the resolver's verdict on its binding: a granted initial_services consent bound to an OLDER draft than the one being activated reads as stale (FB-CONSENT-SERVICES fails); one bound to the draft being activated stands (C07 fix 4)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const planId = identity.planId!;
    const v1 = await createDraftVersion(s.app, identity.caseManager.token, planId);
    const consentV1 = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId, versionId: v1 });
    expect((await decide(s, identity.guardian.token, consentV1, "granted")).statusCode).toBe(200);

    // Staff start over with a NEW draft. Nothing retires v1 (no active
    // version, no edit of v1), so v1's own binding is NOT stale on the wire —
    // yet the content the family granted is v1's, not v2's.
    const v2 = await createDraftVersion(s.app, identity.caseManager.token, planId);
    const read = await s.app.inject({ method: "GET", url: `/api/iep/consents/${consentV1}`, headers: auth(identity.guardian.token) });
    expect(read.json().binding).toMatchObject({ planId, versionId: v1, state: "waiting" });

    const consentCheck = async () => {
      const dry = await s.app.inject({ method: "POST", url: `/api/iep/plans/${planId}/activate`, headers: auth(identity.caseManager.token), payload: { dryRun: true } });
      expect(dry.statusCode, dry.body).toBe(200);
      return (dry.json().checks as { ruleId: string; passed: boolean; finding?: string }[]).find((c) => c.ruleId === "FB-CONSENT-SERVICES");
    };
    const stale = await consentCheck();
    expect(stale).toMatchObject({ passed: false });
    expect(stale!.finding).toContain("(stale)");

    // A grant bound to the draft being activated is a standing grant for it.
    const consentV2 = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP (revised draft).", planId, versionId: v2 });
    expect((await decide(s, identity.guardian.token, consentV2, "granted")).statusCode).toBe(200);
    expect(await consentCheck()).toMatchObject({ passed: true });

    // …until that draft is edited in place after the grant (the pin drifts): stale again, at the gate as on the wire.
    await s.db.insert(spedPresentLevels).values({ tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, planId, versionId: v2, createdBy: identity.caseManager.id, source: "human_entry", area: "reading", narrative: "Added after the family granted consent." });
    await s.db.update(spedIepVersions).set({ contentHash: await computeVersionContentHash(s.db, v2) }).where(eq(spedIepVersions.id, v2));
    const drifted = await s.app.inject({ method: "GET", url: `/api/iep/consents/${consentV2}`, headers: auth(identity.guardian.token) });
    expect(drifted.json().binding).toMatchObject({ versionId: v2, state: "stale" });
    expect(await consentCheck()).toMatchObject({ passed: false });
  }, 90_000);

  it("a revoke committing between the gate evaluation and the activation transaction is seen inside the transaction: 409 conflict, the plan stays approved and the draft stays a draft", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);

    // The activation writes its compliance findings right AFTER evaluating
    // the gate (consent read included) and right BEFORE its transaction —
    // holding that table is where "the request is mid-flight" is observable.
    const lock = await holdTableLock(s, "sped_compliance_results");
    const activation = s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(await waitForLockWait(s, "sped_compliance_results"), "activation did not block after its gate evaluation").toBe(true);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "approved", activeVersionId: null, versionState: "draft", activatedEvents: 0 });

    // The family withdraws while the activation is in flight (the gate has
    // already read the consent as granted).
    const revoked = await revoke(s, f.identity.guardian.token, f.consentId);
    expect(revoked.statusCode, revoked.body).toBe(200);

    await lock.release();
    const res = await activation;
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe("conflict");
    expect(res.json().reason).toBe("consent_changed");
    expect((res.json().checks as { ruleId: string; passed: boolean }[]).map((c) => c.ruleId)).toEqual(["FB-CONSENT-SERVICES"]);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "approved", activeVersionId: null, versionState: "draft", activatedEvents: 0 });
    const [consent] = await s.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, f.consentId));
    expect(consent!.state).toBe("revoked");

    // A fresh grant lets the activation go through again (nothing was left half-applied).
    const again = await requestConsent(s, f.identity.caseManager.token, f.identity.learnerId, { kind: "initial_services", consentText: "We ask again for your consent to begin the services in this IEP.", planId: f.planId });
    expect((await decide(s, f.identity.guardian.token, again, "granted")).statusCode).toBe(200);
    const second = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(second.statusCode, second.body).toBe(200);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "active", activeVersionId: f.versionId, versionState: "active", activatedEvents: 1 });
  }, 90_000);

  it("a draft edit IN FLIGHT during the activation transaction (its UPDATE of the version's content hash uncommitted) makes the activation wait on the version row and refuse: 409 conflict / content_changed, nothing written; the re-signed content activates afterwards (C07 fix 5)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const [before] = await s.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));

    // Exactly what routes/version-sections.ts does in ONE transaction: insert
    // a typed row, recompute + UPDATE the version's content hash — held open
    // (uncommitted) while the activation runs. The fixture's consent is
    // plan-only (no content pin), so nothing in the consent re-check can see
    // this edit: only the version row held inside the transaction can.
    let releaseEdit!: () => void;
    const editHeld = new Promise<void>((resolve) => (releaseEdit = resolve));
    let editApplied!: (applied: { hash: string; pid: number }) => void;
    const applied = new Promise<{ hash: string; pid: number }>((resolve) => (editApplied = resolve));
    const edit = s.db.transaction(async (tx) => {
      const pidRows = await tx.execute(sql`SELECT pg_backend_pid()::int AS pid`);
      await tx.insert(spedPresentLevels).values({ tenantId: f.identity.tenantId, districtId: f.identity.tenantId, schoolId: f.identity.schoolId, learnerId: f.identity.learnerId, planId: f.planId, versionId: f.versionId, createdBy: f.identity.caseManager.id, source: "human_entry", area: "mathematics", narrative: "Edited while the activation was in flight: computes multi-digit sums with regrouping errors." });
      const hash = await computeVersionContentHash(tx, f.versionId);
      await tx.update(spedIepVersions).set({ contentHash: hash }).where(eq(spedIepVersions.id, f.versionId));
      editApplied({ hash, pid: Number((pidRows as unknown as { pid: number }[])[0]!.pid) });
      await editHeld;
    });
    const { hash: drifted, pid: editPid } = await applied;
    expect(drifted).not.toBe(before!.contentHash);

    // The gate reads the committed hash (signature valid for it, consent
    // granted — nothing there can stop it); the transaction then waits on
    // the version row it is about to activate — blocked by THIS edit's
    // backend — and nothing is written.
    const activation = s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(await waitForBlockedBy(s, editPid), "activation did not block on the version row held by the in-flight edit").toBe(true);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "approved", activeVersionId: null, versionState: "draft", activatedEvents: 0 });

    releaseEdit();
    await edit;
    const res = await activation;
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json()).toMatchObject({ code: "conflict", reason: "content_changed", checks: [] });
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "approved", activeVersionId: null, versionState: "draft", activatedEvents: 0 });
    const [after] = await s.db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));
    expect(after!.contentHash).toBe(drifted);

    // No signature is valid for the edited content, so the gate itself now
    // refuses (WAVE1-SIGNATURES-VALID) — the drift was never applied over…
    const unsigned = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(unsigned.statusCode, unsigned.body).toBe(200);
    expect(unsigned.json().canActivate).toBe(false);
    expect((unsigned.json().checks as { ruleId: string; passed: boolean; severity: string }[]).filter((c) => c.severity === "blocking" && !c.passed).map((c) => c.ruleId)).toEqual(["WAVE1-SIGNATURES-VALID"]);
    // …and once the edited content is signed, the activation goes through
    // (nothing was left half-applied by the refused attempt).
    await s.db.insert(spedSignatures).values({ tenantId: f.identity.tenantId, districtId: f.identity.tenantId, schoolId: f.identity.schoolId, learnerId: f.identity.learnerId, createdBy: f.identity.caseManager.id, source: "human_entry", planId: f.planId, versionId: f.versionId, versionHash: drifted, signerPersonId: f.identity.caseManager.id, signerRole: "case_manager", authorityBasis: "sped_team_memberships:test", intent: "approval", consentEstablishing: false, signedText: "I approve this IEP as edited.", signatureKind: "typed", typedName: "Test Case Manager", signedAt: new Date(), validity: "valid" });
    const second = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/activate`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(second.statusCode, second.body).toBe(200);
    expect(await planSnapshot(s, f.planId, f.versionId)).toEqual({ lifecycleState: "active", activeVersionId: f.versionId, versionState: "active", activatedEvents: 1 });
  }, 90_000);
});

/* --------------------------------- resume ---------------------------------- */

/**
 * A decided (approved) MATERIAL recommendation on the seeded learner's plan
 * whose chain lacks only the parent consent. The bootstrap case-manager
 * membership REQUIRES a re-signature, so the saga parks in
 * `waiting_signatures` once it starts.
 */
async function seedMaterialRecommendationAwaitingConsent(s: TestStack, identity: SeededIdentity) {
  const planId = identity.planId!;
  const scope = { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId };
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
      patches: [{ kind: "add_accommodation", accommodation: { name: "Preferential seating", description: "Seat near the front of the room.", context: ["instruction"], settings: ["general education classroom"], evidence: [] } }],
      impact: "Environmental accommodation.",
      requiredChain: computeRequiredChain("material", { staffApproved: false, meetingHeldOrWrittenAgreement: false, priorWrittenNoticeIssued: false, parentConsentGranted: false, signaturesComplete: false, parentNotified: false }),
      state: "decided",
      idempotencyKey: crypto.randomUUID(),
      createdBy: identity.caseManager.id,
    })
    .returning();
  await s.db.insert(spedRecommendationDecisions).values({ ...scope, recommendationId: recommendation!.id, outcome: "approved", decidedBy: identity.caseManager.id, decidedByRole: "case_manager", authorityBasis: "sped_team_memberships:test", reason: "Reasonable change.", decidedAt: new Date(), createdBy: identity.caseManager.id });
  const [pwnNotice] = await s.db
    .insert(spedNotices)
    .values({ ...scope, planId, noticeType: "prior_written_notice", linkedRecommendationId: recommendation!.id, deliveryState: "issued", issuedAt: new Date(), createdBy: identity.caseManager.id })
    .returning();
  await s.db.insert(spedPriorWrittenNotices).values({ ...scope, noticeId: pwnNotice!.id, planId, linkedRecommendationId: recommendation!.id, actionKind: "proposed", actionDescription: "Add an accommodation", explanation: "Evidence supports the change.", proceduralSafeguardsStatement: "Safeguards were provided.", issuingAgency: "Test District", authorId: identity.caseManager.id, createdBy: identity.caseManager.id });
  await s.db.insert(spedMeetings).values({ ...scope, planId, meetingType: "amendment", purpose: "Amendment discussion", timezone: "UTC", status: "held", linkedRecommendationId: recommendation!.id, createdBy: identity.caseManager.id });
  return { planId, versionId, recommendationId: recommendation!.id };
}

async function sagaSnapshot(s: TestStack, f: { planId: string; versionId: string; recommendationId: string }) {
  const [rec] = await s.db.select({ state: spedRecommendations.state }).from(spedRecommendations).where(eq(spedRecommendations.id, f.recommendationId));
  const sagas = await s.db.select({ id: spedApplySagas.id, state: spedApplySagas.state, resultingVersionId: spedApplySagas.resultingVersionId }).from(spedApplySagas).where(eq(spedApplySagas.recommendationId, f.recommendationId));
  const [plan] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
  const amendment = sagas[0]?.resultingVersionId ? (await s.db.select({ state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.id, sagas[0].resultingVersionId)))[0]?.state ?? null : null;
  return { recommendation: rec!.state, sagas: sagas.map((r) => r.state), activeVersionId: plan!.activeVersionId, amendmentState: amendment };
}

describe("resuming a parked saga re-verifies the parent consent before it can activate", () => {
  it("consent revoked while the saga waited on signatures: resume answers 409 required_chain_not_held (parent_consent), the saga stays parked and the draft stays a draft; a fresh grant lets it proceed", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const f = await seedMaterialRecommendationAwaitingConsent(s, identity);

    // Grant through the route: the chain completes, the saga starts and
    // parks on the case manager's required re-signature.
    const consentId = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "We consent to the described amendment.", linkedRecommendationId: f.recommendationId });
    const granted = await decide(s, identity.guardian.token, consentId, "granted");
    expect(granted.statusCode, granted.body).toBe(200);
    const parked = await sagaSnapshot(s, f);
    expect(parked).toEqual({ recommendation: "decided", sagas: ["waiting_signatures"], activeVersionId: f.versionId, amendmentState: "draft" });
    const [saga] = await s.db.select({ id: spedApplySagas.id }).from(spedApplySagas).where(and(eq(spedApplySagas.recommendationId, f.recommendationId), eq(spedApplySagas.state, "waiting_signatures")));

    // The family withdraws; the manual resume must NOT activate the amendment.
    expect((await revoke(s, identity.guardian.token, consentId)).statusCode).toBe(200);
    const resume = await s.app.inject({ method: "POST", url: `/api/iep/sagas/${saga!.id}/resume`, headers: auth(identity.caseManager.token) });
    expect(resume.statusCode, resume.body).toBe(409);
    expect(resume.json().code).toBe("required_chain_not_held");
    expect(resume.json().missingSteps).toEqual(["parent_consent"]);
    expect(await sagaSnapshot(s, f)).toEqual(parked);

    // A new, granted consent bound to the same change restores the chain:
    // the resume proceeds (and, the re-signature still outstanding, parks again).
    const again = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "We consent again to the described amendment.", linkedRecommendationId: f.recommendationId });
    expect((await decide(s, identity.guardian.token, again, "granted")).statusCode).toBe(200);
    const resumeAgain = await s.app.inject({ method: "POST", url: `/api/iep/sagas/${saga!.id}/resume`, headers: auth(identity.caseManager.token) });
    expect(resumeAgain.statusCode, resumeAgain.body).toBe(200);
    expect(resumeAgain.json().state).toBe("waiting_signatures");
    expect(await sagaSnapshot(s, f)).toEqual(parked);
  }, 90_000);
});
