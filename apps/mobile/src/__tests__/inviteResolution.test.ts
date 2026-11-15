import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResolvedInvitation } from "@/lib/api/wire/access";
import { readFileSync } from "node:fs";
import {
  acceptFailureState,
  classifyResolvedInvitation,
  compositeFailureState,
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
  assert.equal(acceptFailureState({ code: "policy.denied_email_unverified" }), "verification_required");
  assert.equal(acceptFailureState({ code: "policy.denied_recipient_mismatch" }), "wrong_account");
  assert.equal(acceptFailureState({ code: "policy.denied_seat_limit" }), "seat_limit");
});

test("a composite accept refused for an unverified email names the verification state", () => {
  // What the shared transport hands the screen for family-svc's
  // 403 { error, code: "policy.denied_email_unverified" }.
  const unverified = {
    code: "SVC_403",
    ref: "AIVO-SVC-403",
    details: { error: "Verify your email address before accepting invitations.", code: "policy.denied_email_unverified", policy: "policy.denied_email_unverified" },
  };
  assert.equal(compositeFailureState(unverified, 403), "verification_required");
  assert.equal(compositeFailureState({ details: { code: "policy.denied_recipient_mismatch" } }, 403), "wrong_account");
  assert.equal(compositeFailureState({ details: { code: "policy.denied_seat_limit" } }, 409), "seat_limit");
});

test("a composite failure with no typed code keeps its status meaning", () => {
  assert.equal(compositeFailureState({ details: { error: "Invite already accepted" } }, 409), "consumed");
  assert.equal(compositeFailureState({ details: { error: "Access denied" } }, 403), "failed");
  assert.equal(compositeFailureState(undefined, null), "failed");
});

test("the accept screen maps composite accept and decline failures through that taxonomy", () => {
  const screen = readFileSync(new URL("../screens/AcceptInvite.tsx", import.meta.url), "utf8");
  const acceptPath = screen.slice(screen.indexOf("const res = await api.acceptInvite("), screen.indexOf("const onDeclinePress"));
  assert.match(acceptPath, /compositeFailureState\(res\.error, statusFromResultEnvelope\(res\)\)/);
  assert.match(acceptPath, /failure in ACCEPT_DENIAL_BODY[\s\S]*inviteT\(ACCEPT_DENIAL_BODY\[/);
  const declinePath = screen.slice(screen.indexOf("const res = await api.declineInvite("), screen.indexOf("return (\n    <ScrollView"));
  assert.match(declinePath, /compositeFailureState\(res\.error, statusFromResultEnvelope\(res\)\)/);
  assert.match(screen, /verification_required: "verificationBody"/);
});
