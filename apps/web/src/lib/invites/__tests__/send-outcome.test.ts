/**
 * Invite send outcomes: a plan/policy refusal on the invitation leg is a
 * denial (nothing was created), only a requirement-leg failure is a true
 * partial, and every family-svc denial code maps to team.hub copy.
 */
import { describe, it, expect } from "vitest";
import { inviteSendDenialKey, sagaOutcome } from "../send-outcome";

describe("saga outcome → parent-facing state", () => {
  const skipped = { ok: false, error: "skipped_invitation_failed", retryable: true };
  const ok = { ok: true, status: 201, invitationId: "rel-1" };

  it("a fully composed saga is complete", () => {
    expect(sagaOutcome({ status: "success", data: { invitation: ok, requirement: ok, partial: false } })).toEqual({
      kind: "complete",
    });
  });

  it("only a REQUIREMENT-leg failure is a true partial (the invite exists)", () => {
    const out = sagaOutcome({
      status: "success",
      data: { invitation: ok, requirement: { ok: false, status: 500, retryable: true }, partial: true, failedLeg: "requirement" },
    });
    expect(out).toEqual({ kind: "partial" });
  });

  it("an entitlement denial on the invitation leg is a denial with the recommended plan, never a partial", () => {
    const out = sagaOutcome({
      status: "success",
      data: {
        invitation: { ok: false, status: 409, retryable: false, code: "LEARNER_RELATIONSHIP_LIMIT_REACHED", recommendedPlanId: "premium" },
        requirement: skipped,
        partial: true,
        failedLeg: "invitation",
        retryable: false,
      },
    });
    expect(out).toEqual({ kind: "denied", denialKey: "denySeatLimit", recommendedPlanId: "premium" });
  });

  it("a denial without an upgrade path carries no plan", () => {
    const out = sagaOutcome({
      status: "success",
      data: {
        invitation: { ok: false, status: 402, retryable: false, code: "LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE", recommendedPlanId: null },
        requirement: skipped,
        partial: true,
        failedLeg: "invitation",
      },
    });
    expect(out).toEqual({ kind: "denied", denialKey: "denySubscriptionInactive", recommendedPlanId: null });
  });

  it("an unstructured invitation-leg failure means nothing was created → failed, not partial", () => {
    const out = sagaOutcome({
      status: "success",
      data: { invitation: { ok: false, status: 503, retryable: true }, requirement: skipped, partial: true, failedLeg: "invitation" },
    });
    expect(out).toEqual({ kind: "failed" });
  });

  it("a transport/BFF error or a missing body is a failure", () => {
    expect(sagaOutcome({ status: "error" })).toEqual({ kind: "failed" });
    expect(sagaOutcome({ status: "success", data: null })).toEqual({ kind: "failed" });
  });
});

describe("invite send-denial codes", () => {
  it("maps every family-svc entitlement / policy / scope code to team.hub copy", () => {
    expect(inviteSendDenialKey("LEARNER_RELATIONSHIP_LIMIT_REACHED")).toBe("denySeatLimit");
    expect(inviteSendDenialKey("LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED")).toBe("denySeatLimit");
    expect(inviteSendDenialKey("policy.denied_seat_limit")).toBe("denySeatLimit");
    expect(inviteSendDenialKey("LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED")).toBe("denyRoleNotIncluded");
    expect(inviteSendDenialKey("LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE")).toBe("denySubscriptionInactive");
    expect(inviteSendDenialKey("LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED")).toBe("denyOrgAssignment");
    expect(inviteSendDenialKey("scope.school_not_assigned")).toBe("denyNotAllowed");
    expect(inviteSendDenialKey("scope.organization_mismatch")).toBe("denyNotAllowed");
  });

  it("unknown, inherited or non-string codes are not denials", () => {
    expect(inviteSendDenialKey("SOMETHING_ELSE")).toBeUndefined();
    expect(inviteSendDenialKey("toString")).toBeUndefined();
    expect(inviteSendDenialKey(409)).toBeUndefined();
    expect(inviteSendDenialKey(undefined)).toBeUndefined();
  });
});
