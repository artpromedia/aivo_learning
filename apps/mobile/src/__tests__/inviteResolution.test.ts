import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResolvedInvitation } from "@/lib/api/wire/access";
import {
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
  assert.equal(classifyResolvedInvitation(resolved("caregiver")), "pending");
  assert.equal(classifyResolvedInvitation(resolved("caregiver", { status: "ACCEPTED" })), "consumed");
  assert.equal(classifyResolvedInvitation(resolved("caregiver", { matchedBy: "consumed_token" })), "consumed");
  assert.equal(classifyResolvedInvitation(null), "fallback");
});
