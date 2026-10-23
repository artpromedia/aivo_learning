import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResolvedInvitation } from "@/lib/api/wire/access";
import {
  acceptFailureState,
  classifyResolvedInvitation,
  pendingInviteFromResolved,
} from "../inviteResolution.ts";

const resolved = (relationship: ResolvedInvitation["invitation"]["relationship"], overrides: Partial<ResolvedInvitation["invitation"]> = {}): ResolvedInvitation => ({
  invitation: {
    id: "inv-1",
    learnerId: "learner-1",
    relationship,
    invitationSource: "parent_invited",
    recipientEmail: "caregiver@example.com",
    recipientPhone: null,
    status: "PENDING",
    preset: null,
    permissions: [],
    expiresAt: null,
    publicRef: null,
    acceptedAt: null,
    matchedBy: "token",
    ...overrides,
  },
  grant: null,
});

test("maps canonical invitation relationships to mobile roles", () => {
  const cases = [
    ["caregiver", "caregiver"],
    ["district_therapist", "therapist"],
    ["parent_invited_therapist", "therapist"],
    ["district_teacher", "teacher"],
    ["parent_invited_teacher", "teacher"],
    ["guardian", "parent"],
  ] as const;
  for (const [relationship, role] of cases) {
    assert.equal(pendingInviteFromResolved(resolved(relationship)).role, role);
  }
});

test("passes canonical learner and recipient email into the pending invite", () => {
  const invite = pendingInviteFromResolved(resolved("caregiver"));
  assert.deepEqual(invite, {
    role: "caregiver",
    learnerId: "learner-1",
    invitedEmail: "caregiver@example.com",
    invitedAt: undefined,
  });
});

test("classifies exact token resolution states", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");
  assert.equal(classifyResolvedInvitation(resolved("caregiver"), now), "pending");
  assert.equal(
    classifyResolvedInvitation(resolved("caregiver", { expiresAt: "2025-12-31T23:59:59.000Z" }), now),
    "expired",
  );
  assert.equal(
    classifyResolvedInvitation(resolved("caregiver", { expiresAt: "2026-01-01T00:00:01.000Z" }), now),
    "pending",
  );
  assert.equal(classifyResolvedInvitation(resolved("caregiver", { status: "EXPIRED" }), now), "expired");
  assert.equal(classifyResolvedInvitation(resolved("caregiver", { status: "ACCEPTED" })), "consumed");
  assert.equal(classifyResolvedInvitation(resolved("caregiver", { matchedBy: "consumed_token" })), "consumed");
  assert.equal(classifyResolvedInvitation(null), "fallback");
});

test("classifies canonical accept failure codes", () => {
  assert.equal(acceptFailureState({ code: "policy.denied_already_consumed" }), "consumed");
  assert.equal(acceptFailureState({ code: "policy.denied_status_expired" }), "expired");
  assert.equal(acceptFailureState({ code: "policy.denied_duplicate_grant" }), "failed");
  assert.equal(acceptFailureState({ code: "other" }), "failed");
  assert.equal(acceptFailureState({ code: "IDENTITY_VERIFICATION_REQUIRED" }), "verification_required");
  assert.equal(acceptFailureState({ code: "WRONG_ACCOUNT" }), "wrong_account");
  assert.equal(acceptFailureState({ code: "SSO_REAUTH_REQUIRED" }), "reauth_required");
  assert.equal(acceptFailureState({ code: "SEAT_LIMIT_REACHED" }), "seat_limit");
});
