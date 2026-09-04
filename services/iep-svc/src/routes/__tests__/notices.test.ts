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
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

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
});
