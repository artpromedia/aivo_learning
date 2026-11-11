/**
 * Activation has ONE authority (real Postgres; skips cleanly when
 * `AIVO_TEST_DATABASE_URL` is unset).
 *
 * Proves, on the real app, the invariants `lib/activation.ts`,
 * `lib/signer-policy.ts` and `lib/draft-lock.ts` exist for:
 *   - a state-only transition never produces an active plan;
 *   - a named meeting is held to the same rules as an auto-selected one;
 *   - activation binds the exact version + content hash the caller reviewed;
 *   - every required signer must have signed the exact current content;
 *   - a draft write that loses the race to an activation is refused and
 *     leaves the activated content untouched;
 *   - a successful activation commits pointer, transition record, duties
 *     and outbox together.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  learners,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedLifecycleTransitions,
  spedMeetings,
  spedTeamMemberships,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { setupTestStack, type TestStack } from "./helpers.js";
import { activate, auth, insertSignature, learnerScopeOf, outboxPayloads, seedActivatablePlan, type ActivatablePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

async function head(s: TestStack, f: ActivatablePlan) {
  const [plan] = await s.db.select({ lifecycleState: spedIepPlans.lifecycleState, activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
  const [version] = await s.db.select({ state: spedIepVersions.state, contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId));
  return { lifecycleState: plan!.lifecycleState, activeVersionId: plan!.activeVersionId, versionState: version!.state, contentHash: version!.contentHash };
}

const failedRules = (body: { checks: { ruleId: string; passed: boolean; severity: string }[] }) => body.checks.filter((c) => !c.passed && c.severity === "blocking").map((c) => c.ruleId);

describe("activation has one authority", () => {
  it("the generic lifecycle transition cannot produce an active plan: approved -> active is refused and nothing moves", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/transition`, headers: auth(f.identity.caseManager.token), payload: { toState: "active", reason: "Skip the gate." } });
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe("activation_required");
    expect(await head(s, f)).toEqual({ lifecycleState: "approved", activeVersionId: null, versionState: "draft", contentHash: f.contentHash });
  }, 60_000);

  it("a named meeting is validated like an auto-selected one: another plan's meeting, the wrong type and a meeting not held are each refused; the real one activates", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const other = await seedActivatablePlan(s);
    const scope = learnerScopeOf(f.identity);
    const [wrongType] = await s.db.insert(spedMeetings).values({ ...scope, planId: f.planId, meetingType: "annual_review", purpose: "Annual review", timezone: "UTC", status: "held" }).returning({ id: spedMeetings.id });
    const [notHeld] = await s.db.insert(spedMeetings).values({ ...scope, planId: f.planId, meetingType: "initial_iep", purpose: "Rescheduled", timezone: "UTC", status: "scheduled" }).returning({ id: spedMeetings.id });

    for (const [label, meetingId] of [
      ["another plan's meeting", other.meetingId],
      ["wrong meeting type", wrongType!.id],
      ["meeting not held", notHeld!.id],
    ] as const) {
      const res = await activate(s, f.identity.caseManager.token, f.planId, { meetingId });
      expect(res.statusCode, `${label}: ${res.body}`).toBe(200);
      expect(res.json().canActivate, label).toBe(false);
      expect(failedRules(res.json()), label).toContain("WAVE1-MEETING-RECORDED");
      expect((await head(s, f)).lifecycleState, label).toBe("approved");
    }

    const ok = await activate(s, f.identity.caseManager.token, f.planId, { meetingId: f.meetingId });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().canActivate, ok.body).toBe(true);
  }, 90_000);

  it("activation binds the exact reviewed draft: a stale expectedContentHash or another expectedVersionId is a 409 and activates nothing", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    for (const payload of [{ expectedVersionId: f.versionId, expectedContentHash: "0".repeat(64) }, { expectedVersionId: crypto.randomUUID() }]) {
      const res = await activate(s, f.identity.caseManager.token, f.planId, payload);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json()).toMatchObject({ code: "conflict", reason: "expected_version_mismatch", currentVersionId: f.versionId, currentContentHash: f.contentHash });
    }
    expect(await head(s, f)).toMatchObject({ lifecycleState: "approved", activeVersionId: null, versionState: "draft" });
  }, 60_000);

  it("every required signer must have signed the exact content: one signature does not cover a second required signer", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    // A second REQUIRED signer joins the team; only the case manager has signed.
    await s.db.insert(spedTeamMemberships).values({ ...learnerScopeOf(f.identity), planId: f.planId, personId: f.identity.provider.id, role: "special_education_teacher", relationshipBasis: "assigned_by:case_manager (test fixture)", canReview: true, signatureRequired: true, effectiveAt: new Date(), state: "active" });

    const blocked = await activate(s, f.identity.caseManager.token, f.planId);
    expect(blocked.statusCode, blocked.body).toBe(200);
    expect(blocked.json().canActivate).toBe(false);
    expect(failedRules(blocked.json())).toEqual(["WAVE1-SIGNATURES-VALID"]);

    const status = await s.app.inject({ method: "GET", url: `/api/iep/versions/${f.versionId}/signature-status`, headers: auth(f.identity.caseManager.token) });
    expect(status.statusCode, status.body).toBe(200);
    expect(status.json().complete).toBe(false);
    expect(status.json().required).toEqual(
      expect.arrayContaining([
        { personId: f.identity.caseManager.id, role: "case_manager", signed: true, resignRequired: false },
        { personId: f.identity.provider.id, role: "special_education_teacher", signed: false, resignRequired: false },
      ]),
    );

    // A signature under a role the person does not hold on this team does not count.
    await insertSignature(s, f.identity, { planId: f.planId, versionId: f.versionId, versionHash: f.contentHash, signerPersonId: f.identity.provider.id, signerRole: "lea_representative" });
    expect((await activate(s, f.identity.caseManager.token, f.planId, { dryRun: true })).json().canActivate).toBe(false);

    await insertSignature(s, f.identity, { planId: f.planId, versionId: f.versionId, versionHash: f.contentHash, signerPersonId: f.identity.provider.id, signerRole: "special_education_teacher" });
    const ok = await activate(s, f.identity.caseManager.token, f.planId);
    expect(ok.json().canActivate, ok.body).toBe(true);
  }, 90_000);

  it("a signature captured before an edit no longer satisfies the content: status reports re-sign required and activation is blocked", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const edit = await s.app.inject({
      method: "POST",
      url: `/api/iep/versions/${f.versionId}/present-levels`,
      headers: auth(f.identity.caseManager.token),
      payload: { area: "writing", narrative: "Writes simple sentences; paragraph organisation needs explicit instruction." },
    });
    expect(edit.statusCode, edit.body).toBe(201);
    const after = await head(s, f);
    expect(after.contentHash).not.toBe(f.contentHash);

    const status = await s.app.inject({ method: "GET", url: `/api/iep/versions/${f.versionId}/signature-status`, headers: auth(f.identity.caseManager.token) });
    expect(status.json()).toMatchObject({ complete: false, collectedCount: 0, staleCount: 1 });
    expect(status.json().required).toEqual([{ personId: f.identity.caseManager.id, role: "case_manager", signed: false, resignRequired: true }]);

    const blocked = await activate(s, f.identity.caseManager.token, f.planId);
    expect(blocked.json().canActivate).toBe(false);
    expect(failedRules(blocked.json())).toContain("WAVE1-SIGNATURES-VALID");
    expect(blocked.json().checks.find((c: { ruleId: string }) => c.ruleId === "WAVE1-SIGNATURES-VALID").finding).toMatch(/earlier content/);
  }, 60_000);

  it("a draft write that loses the race to an activation is refused (409 version_not_draft) and the activated content is untouched", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const goalsBefore = (await s.db.select({ id: spedGoals.id }).from(spedGoals).where(eq(spedGoals.versionId, f.versionId))).length;

    // Stand in for an activation in flight: hold the version row, let the
    // write pass its pre-transaction draft check and queue behind the lock,
    // then commit the version as active.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let lockTaken!: () => void;
    const locked = new Promise<void>((resolve) => (lockTaken = resolve));
    const holder = s.db.transaction(async (tx) => {
      await tx.select({ id: spedIepVersions.id }).from(spedIepVersions).where(eq(spedIepVersions.id, f.versionId)).for("update");
      lockTaken();
      await held;
      await tx.update(spedIepVersions).set({ state: "active", activatedAt: new Date() }).where(eq(spedIepVersions.id, f.versionId));
    });
    await locked;
    const write = s.app.inject({
      method: "POST",
      url: `/api/iep/versions/${f.versionId}/goals`,
      headers: auth(f.identity.caseManager.token),
      payload: { statement: "A goal written while activation was committing.", domain: "writing", baselineStatement: "b", targetStatement: "t" },
    });
    let queued = false;
    for (let i = 0; i < 200 && !queued; i += 1) {
      const rows = await s.db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE '%sped_goals%'`);
      queued = Number((rows as unknown as { n: number }[])[0]?.n ?? 0) > 0;
      if (!queued) await new Promise((r) => setTimeout(r, 25));
    }
    expect(queued, "the draft write must be waiting on the version row").toBe(true);
    release();
    await holder;
    const res = await write;

    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe("version_not_draft");
    const goalsAfter = (await s.db.select({ id: spedGoals.id }).from(spedGoals).where(eq(spedGoals.versionId, f.versionId))).length;
    expect(goalsAfter).toBe(goalsBefore);
    expect((await head(s, f)).contentHash).toBe(f.contentHash);
  }, 60_000);

  it("a successful activation commits the pointer, the transition record, the duties and the outbox together", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);
    const res = await activate(s, f.identity.caseManager.token, f.planId, { expectedVersionId: f.versionId, expectedContentHash: f.contentHash });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().canActivate, res.body).toBe(true);
    // goal measure + accommodation (assigned) + the named provider's prescription (materialized).
    expect(res.json().receipt).toMatchObject({ contentHash: f.contentHash, responsibilitiesDelivered: 3, responsibilitiesCarriedForward: 0 });

    expect(await head(s, f)).toEqual({ lifecycleState: "active", activeVersionId: f.versionId, versionState: "active", contentHash: f.contentHash });
    const transitions = await s.db.select({ fromState: spedLifecycleTransitions.fromState, toState: spedLifecycleTransitions.toState }).from(spedLifecycleTransitions).where(eq(spedLifecycleTransitions.planId, f.planId));
    expect(transitions).toContainEqual({ fromState: "approved", toState: "active" });
    const duties = await s.db.select({ subjectKind: spedImplementationResponsibilities.subjectKind, state: spedImplementationResponsibilities.state }).from(spedImplementationResponsibilities).where(eq(spedImplementationResponsibilities.versionId, f.versionId));
    expect(duties.map((d) => d.subjectKind).sort()).toEqual(["accommodation", "goal_measure", "service_prescription"]);
    const activated = await outboxPayloads(s, EVENTS.IEP_VERSION_ACTIVATED, f.planId);
    expect(activated).toHaveLength(1);
    expect(activated[0]).toMatchObject({ versionId: f.versionId, planId: f.planId, contentHash: f.contentHash, priorActiveVersionId: null, responsibilitiesDelivered: 3 });

    // Activating again finds no draft to activate and changes nothing.
    const again = await activate(s, f.identity.caseManager.token, f.planId);
    expect(again.json().canActivate).toBe(false);
    expect(await head(s, f)).toMatchObject({ lifecycleState: "active", activeVersionId: f.versionId });
  }, 60_000);

  it("transition requirements apply by the learner's AGE, not by whether a transition plan row exists; an unknown date of birth is reported", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivatablePlan(s);

    // No date of birth on record: said so (non-blocking), decided from content as before.
    const unknown = await activate(s, f.identity.caseManager.token, f.planId, { dryRun: true });
    expect(unknown.json().canActivate, unknown.body).toBe(true);
    expect(unknown.json().checks.find((c: { ruleId: string }) => c.ruleId === "FACT-LEARNER-DATE-OF-BIRTH")).toMatchObject({ severity: "required", passed: false });
    expect(unknown.json().policy.applicability).toMatchObject({ unknownFacts: ["learner_date_of_birth"], transitionAge: { applies: false, source: "version_content_fallback" } });
    expect(unknown.json().policy.appliedLayers[0]).toMatchObject({ layer: "federal_baseline" });

    // The learner turns 16 while this version is in force. There is NO transition
    // plan on the draft — which used to switch the requirement off.
    const turnsSixteenInSixMonths = new Date(Date.now() + 182 * 24 * 3600 * 1000);
    const dob = `${turnsSixteenInSixMonths.getUTCFullYear() - 16}-${String(turnsSixteenInSixMonths.getUTCMonth() + 1).padStart(2, "0")}-${String(turnsSixteenInSixMonths.getUTCDate()).padStart(2, "0")}`;
    await s.db.update(learners).set({ dateOfBirth: dob }).where(eq(learners.id, f.identity.learnerId));
    const due = await activate(s, f.identity.caseManager.token, f.planId, { dryRun: true });
    expect(due.json().policy.applicability.transitionAge).toMatchObject({ applies: true, source: "learner_date_of_birth", ageAtEnd: 16, threshold: 16 });
    expect(due.json().checks.some((c: { ruleId: string }) => c.ruleId === "FACT-LEARNER-DATE-OF-BIRTH")).toBe(false);
    const transitionChecks = due.json().checks.filter((c: { ruleId: string }) => /TRANSITION/i.test(c.ruleId));
    expect(transitionChecks.length, JSON.stringify(due.json().checks.map((c: { ruleId: string }) => c.ruleId))).toBeGreaterThan(0);
    expect(transitionChecks.every((c: { passed: boolean }) => c.passed === false)).toBe(true);

    // A younger learner: the same draft owes no transition content.
    await s.db.update(learners).set({ dateOfBirth: `${new Date().getUTCFullYear() - 10}-01-15` }).where(eq(learners.id, f.identity.learnerId));
    const young = await activate(s, f.identity.caseManager.token, f.planId, { dryRun: true });
    expect(young.json().policy.applicability.transitionAge.applies).toBe(false);
    expect(young.json().checks.filter((c: { ruleId: string }) => /TRANSITION/i.test(c.ruleId))).toEqual([]);
    expect(young.json().canActivate).toBe(true);
  }, 90_000);
});

