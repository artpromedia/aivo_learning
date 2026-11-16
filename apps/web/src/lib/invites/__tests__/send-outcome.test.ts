/**
 * Invite send outcomes: a plan/policy refusal on the invitation leg is a
 * denial (nothing was created), only a requirement-leg failure is a true
 * partial, and every family-svc denial code maps to team.hub copy.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  denialUpgradePrompt,
  inviteSendDenialKey,
  inviteUpgradePrompt,
  reminderWentOut,
  sagaOutcome,
  type InviteUpgradeMessageKey,
} from "../send-outcome";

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

describe("plan denial → upgrade prompt (never an error)", () => {
  it("a role the Free plan excludes routes to the recommended plan", () => {
    expect(inviteUpgradePrompt({ role: "teacher", recommendedPlanId: "pro" })).toEqual({ plan: "pro", messageKey: "upgrade.toPro" });
    expect(inviteUpgradePrompt({ role: "caregiver", recommendedPlanId: "premium" })).toEqual({
      plan: "premium",
      messageKey: "upgrade.toPremium",
    });
  });

  it("a second parent is offered Premium with the dedicated copy", () => {
    expect(inviteUpgradePrompt({ role: "parent", recommendedPlanId: "premium" })).toEqual({
      plan: "premium",
      messageKey: "upgrade.secondParentPremium",
    });
  });

  it("a lapsed paid plan routes back to that plan with reactivation copy", () => {
    expect(inviteUpgradePrompt({ role: "teacher", recommendedPlanId: "pro", subscriptionInactive: true })).toEqual({
      plan: "pro",
      messageKey: "errors.LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE",
    });
  });

  it("no consumer recommendation (Premium full, Enterprise, unknown) is not an upgrade", () => {
    expect(inviteUpgradePrompt({ role: "teacher", recommendedPlanId: null })).toBeNull();
    expect(inviteUpgradePrompt({ role: "teacher", recommendedPlanId: "enterprise" })).toBeNull();
    expect(inviteUpgradePrompt({ role: "teacher", recommendedPlanId: undefined })).toBeNull();
  });

  it("only plan denials become prompts — scope and org routing keep their denial copy", () => {
    expect(denialUpgradePrompt("denyRoleNotIncluded", "therapist", "pro")).toEqual({ plan: "pro", messageKey: "upgrade.toPro" });
    expect(denialUpgradePrompt("denySeatLimit", "parent", "premium")).toEqual({
      plan: "premium",
      messageKey: "upgrade.secondParentPremium",
    });
    expect(denialUpgradePrompt("denySubscriptionInactive", "teacher", "premium")?.messageKey).toBe(
      "errors.LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE",
    );
    expect(denialUpgradePrompt("denyOrgAssignment", "teacher", "pro")).toBeNull();
    expect(denialUpgradePrompt("denyNotAllowed", "teacher", "pro")).toBeNull();
    expect(denialUpgradePrompt("denySeatLimit", "teacher", null)).toBeNull();
  });

  it("every prompt key resolves in every locale catalog (team.seats)", () => {
    const keys: InviteUpgradeMessageKey[] = [
      "upgrade.toPro",
      "upgrade.toPremium",
      "upgrade.secondParentPremium",
      "errors.LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE",
    ];
    const dir = join(__dirname, "../../../../messages");
    const catalogs = readdirSync(dir).filter((f) => f.endsWith(".json"));
    expect(catalogs.length).toBeGreaterThanOrEqual(10);
    for (const file of catalogs) {
      const seats = (JSON.parse(readFileSync(join(dir, file), "utf8")) as { team: { seats: Record<string, unknown> } }).team.seats;
      for (const key of [...keys, "upgrade.cta"]) {
        const value = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], seats);
        expect(typeof value, `${file} team.seats.${key}`).toBe("string");
      }
    }
  });
});

describe("reminder delivery → may the page say it was sent", () => {
  it("a reminder family-svc could not send is not a sent reminder", () => {
    expect(reminderWentOut("failed")).toBe(false);
    expect(reminderWentOut("not_sent")).toBe(false);
  });

  it("sent, queued for the provider, or held in the outbox counts as sent", () => {
    for (const status of ["sent", "queued", "pending"]) expect(reminderWentOut(status)).toBe(true);
  });

  it("an answer with no delivery status keeps the meaning it had before one was reported", () => {
    expect(reminderWentOut(undefined)).toBe(true);
  });
});
