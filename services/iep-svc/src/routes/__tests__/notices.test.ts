process.env.NODE_ENV = "test";

/**
 * PWN countersign authority (design handoff 2026-09, S1; red-team P0-01).
 *
 * A countersign is the second-human legal review of a prior written notice
 * and carries `notice.issue` authority. Only the plan's case manager or a
 * team member holding the NAMED `canApprove` capability may countersign;
 * a classroom teacher, a service provider, and a SPED lead acting by role
 * alone are all denied with the one stable code. The author may never
 * countersign their own PWN (409), and the receipt records the reviewer.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { spedIepPlans, spedRecommendations } from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { seedActivePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("PWN countersign (notice.issue authority)", () => {
  it("only the case manager or a NAMED reviewer countersigns; provider / teacher / SPED-lead-by-role are denied; the author cannot self-countersign", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db, { app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const cm = { authorization: `Bearer ${identity.caseManager.token}` };

    const notice = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/notices`,
      headers: cm,
      payload: { noticeType: "prior_written_notice", planId, linkedVersionId: versionId },
    });
    expect(notice.statusCode, notice.body).toBe(201);
    const noticeId = notice.json().id as string;

    const pwn = await app.inject({
      method: "POST",
      url: `/api/iep/notices/${noticeId}/pwn`,
      headers: cm,
      payload: {
        actionKind: "proposed",
        actionDescription: "Raise the main-idea accuracy target to 90%.",
        explanation: "Independent probe data supports a more ambitious target.",
        issuingAgency: "Test School District",
      },
    });
    expect(pwn.statusCode, pwn.body).toBe(201);
    const pwnId = pwn.json().id as string;
    const countersign = (token: string) => app.inject({ method: "POST", url: `/api/iep/pwn/${pwnId}/countersign`, headers: { authorization: `Bearer ${token}` }, payload: {} });

    // The author may never review their own notice.
    const self = await countersign(identity.caseManager.token);
    expect(self.statusCode).toBe(409);
    expect(self.json().code).toBe("reviewer_equals_author");

    // Implementers hold no notice authority — one stable denial, no leak.
    for (const [label, token] of [
      ["classroom teacher", identity.teacher.token],
      ["service provider", identity.provider.token],
      ["SPED lead by role only", identity.spedLead.token],
      ["guardian", identity.guardian.token],
    ] as const) {
      const denied = await countersign(token);
      expect(denied.statusCode, `${label}: ${denied.body}`).toBe(403);
      expect(denied.json().code, label).toBe("IEP_CAPABILITY_REQUIRED");
    }

    // Still un-reviewed after every denial.
    const before = await app.inject({ method: "GET", url: `/api/iep/pwn/${pwnId}`, headers: cm });
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json().reviewerId ?? null).toBeNull();

    // The case manager names the SPED lead as a reviewer with `canApprove`.
    const roster = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/team`,
      headers: cm,
      payload: { personId: identity.spedLead.id, role: "lea_representative", relationshipBasis: "named PWN reviewer", canApprove: true, canReview: true },
    });
    expect(roster.statusCode, roster.body).toBe(201);

    const reviewed = await countersign(identity.spedLead.token);
    expect(reviewed.statusCode, reviewed.body).toBe(200);
    expect(reviewed.json().reviewerId).toBe(identity.spedLead.id);
    expect(reviewed.json().reviewerCountersignedAt).toBeTruthy();
  });

  it("a countersign covers the content the reviewer saw: an edit withdraws it (and the narrative), issue is blocked until re-reviewed, and an issued notice is frozen", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db, { app });
    const planId = identity.planId!;
    const cm = { authorization: `Bearer ${identity.caseManager.token}` };
    const reviewer = { authorization: `Bearer ${identity.spedLead.token}` };
    const roster = await app.inject({ method: "POST", url: `/api/iep/plans/${planId}/team`, headers: cm, payload: { personId: identity.spedLead.id, role: "lea_representative", relationshipBasis: "named PWN reviewer", canApprove: true, canReview: true } });
    expect(roster.statusCode, roster.body).toBe(201);

    const notice = await app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/notices`, headers: cm, payload: { noticeType: "prior_written_notice", planId } });
    expect(notice.statusCode, notice.body).toBe(201);
    const noticeId = notice.json().id as string;
    const created = await app.inject({
      method: "POST",
      url: `/api/iep/notices/${noticeId}/pwn`,
      headers: cm,
      payload: {
        actionKind: "proposed",
        actionDescription: "Add 30 minutes per week of reading instruction.",
        explanation: "Fluency probes show the current minutes are not closing the gap.",
        issuingAgency: "Test School District",
        evidenceReliedUpon: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        proceduralSafeguardsStatement: "You may request mediation or file a due process complaint.",
        assistanceResources: ["State Parent Training and Information Center"],
        optionsConsidered: [{ option: "Keep the current minutes", rejectedReason: "Progress is below the aim line." }],
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const pwnId = created.json().id as string;
    const patch = (payload: Record<string, unknown>) => app.inject({ method: "PATCH", url: `/api/iep/pwn/${pwnId}`, headers: cm, payload });
    const narrative = () => app.inject({ method: "POST", url: `/api/iep/pwn/${pwnId}/narrative`, headers: cm, payload: {} });
    const countersign = () => app.inject({ method: "POST", url: `/api/iep/pwn/${pwnId}/countersign`, headers: reviewer, payload: {} });
    const issue = () => app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/issue`, headers: cm, payload: {} });

    expect((await narrative()).statusCode).toBe(200);
    expect((await countersign()).statusCode).toBe(200);

    // Re-sending a field with the SAME value is not a change: the review stands.
    const same = await patch({ explanation: "Fluency probes show the current minutes are not closing the gap." });
    expect(same.statusCode, same.body).toBe(200);
    expect(same.json()).toMatchObject({ reviewInvalidated: false, narrativeInvalidated: false, reviewerId: identity.spedLead.id });

    // A real edit withdraws the countersign and the narrative drafted from the earlier fields.
    const edited = await patch({ actionDescription: "Add 60 minutes per week of reading instruction." });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json()).toMatchObject({ reviewInvalidated: true, narrativeInvalidated: true, reviewerId: null, reviewerCountersignedAt: null, narrativeText: null });

    const blocked = await issue();
    expect(blocked.statusCode, blocked.body).toBe(409);
    expect(blocked.json().issues).toEqual(expect.arrayContaining(["pwn-missing:reviewerId", "pwn-missing:reviewerCountersignedAt"]));

    // Re-drafted and re-reviewed against the edited content, it issues.
    const redrafted = await narrative();
    expect(redrafted.json().narrativeText).toContain("60 minutes per week");
    expect((await countersign()).statusCode).toBe(200);
    const issued = await issue();
    expect(issued.statusCode, issued.body).toBe(200);
    expect(issued.json().deliveryState).toBe("issued");

    // Issued content is frozen, and a second issue is refused.
    const late = await patch({ explanation: "Changed after issue." });
    expect(late.statusCode).toBe(409);
    expect(late.json().code).toBe("notice_already_issued");
    expect((await issue()).statusCode).toBe(409);
  }, 60_000);

  it("delivery moves forward only, and a failed delivery is not notice: an approved amendment waits until a delivery succeeds", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const cm = { authorization: `Bearer ${f.identity.caseManager.token}` };
    const rec = await s.app.inject({
      method: "POST",
      url: `/api/iep/plans/${f.planId}/recommendations`,
      headers: cm,
      payload: {
        baseVersionId: f.versionId,
        title: "Raise the fluency target",
        rationale: "Recent probes are at the current target.",
        sufficiency: "Sufficient evidence per the case manager's review.",
        materiality: "minor",
        patches: [{ kind: "update_goal_target", goalId: f.goalId, from: { targetStatement: "90 wcpm on grade-level passages." }, to: { targetStatement: "100 wcpm on grade-level passages." } }],
        evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        impact: "Raises one goal's target.",
        idempotencyKey: `notice-delivery-${crypto.randomUUID()}`,
      },
    });
    expect(rec.statusCode, rec.body).toBe(201);
    const recommendationId = rec.json().id as string;
    const notice = await s.app.inject({ method: "POST", url: `/api/iep/learners/${f.identity.learnerId}/notices`, headers: cm, payload: { noticeType: "meeting_notice", planId: f.planId, linkedRecommendationId: recommendationId } });
    const noticeId = notice.json().id as string;
    const deliver = (state: string) => s.app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/deliver`, headers: cm, payload: { state, method: "email" } });

    expect((await deliver("delivered")).json().code).toBe("not_issued");
    expect((await s.app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/issue`, headers: cm, payload: {} })).statusCode).toBe(200);
    // The channel reports the notice did not arrive.
    expect((await deliver("delivery_failed")).json().deliveryState).toBe("delivery_failed");

    const decision = await s.app.inject({ method: "POST", url: `/api/iep/recommendations/${recommendationId}/decision`, headers: cm, payload: { outcome: "approved", reason: "Team agrees." } });
    expect(decision.statusCode, decision.body).toBe(201);
    // Approved, but the family has not been notified: nothing is applied.
    expect(decision.json().saga ?? null).toBeNull();
    const [planBefore] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
    expect(planBefore!.activeVersionId).toBe(f.versionId);

    // A later delivery succeeds — the waiting amendment applies.
    const delivered = await deliver("delivered");
    expect(delivered.statusCode, delivered.body).toBe(200);
    expect(delivered.json()).toMatchObject({ deliveryState: "delivered", deliveryMethod: "email" });
    const [applied] = await s.db.select({ state: spedRecommendations.state }).from(spedRecommendations).where(eq(spedRecommendations.id, recommendationId));
    expect(applied!.state).toBe("applied");
    const [planAfter] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
    expect(planAfter!.activeVersionId).not.toBe(f.versionId);

    // Forward only: an acknowledged notice is never rewritten as failed or merely delivered.
    expect((await deliver("acknowledged")).json().deliveryState).toBe("acknowledged");
    for (const weaker of ["delivery_failed", "delivered", "viewed"]) {
      const res = await deliver(weaker);
      expect(res.statusCode, `${weaker}: ${res.body}`).toBe(409);
      expect(res.json()).toMatchObject({ code: "delivery_regression", deliveryState: "acknowledged" });
    }
    const repeat = await deliver("acknowledged");
    expect(repeat.statusCode).toBe(200);
  }, 120_000);
});
