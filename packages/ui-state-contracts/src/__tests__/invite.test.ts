import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INVITE_GATE_STATES,
  ENUMERATION_SAFE_REASONS,
  gateStateForProbe,
  gateRootId,
  toKebab,
  AUTH_IDS,
  type InviteReason,
} from "../invite.ts";

test("probe reason → gate state, including the collaboration sign-in fork", () => {
  assert.equal(gateStateForProbe("identity_valid", false), "identity-welcome");
  assert.equal(gateStateForProbe("collaboration", true), "collab-sign-in");
  assert.equal(gateStateForProbe("collaboration", false), "identity-welcome");
  const unavailable: InviteReason[] = [
    "invalid", "unknown", "revoked", "expired", "consumed", "rate_limited", "offline", "server_error",
  ];
  for (const r of unavailable) {
    const s = gateStateForProbe(r, false);
    assert.equal(s, `unavailable-${toKebab(r as Exclude<InviteReason, "identity_valid" | "collaboration">)}`);
    assert.ok((INVITE_GATE_STATES as readonly string[]).includes(s));
  }
});

test("every gate state resolves a root id, matching the existing mobile testIDs", () => {
  assert.equal(gateRootId("probing"), "auth-invite-gate-probing");
  assert.equal(gateRootId("identity-welcome"), "auth-invite-gate");
  assert.equal(gateRootId("collab-sign-in"), "auth-invite-gate-signin");
  assert.equal(gateRootId("mismatch"), "auth-invite-mismatch");
  assert.equal(gateRootId("accepted"), "auth-invite-accepted");
  assert.equal(gateRootId("unavailable-server-error"), "auth-invite-unavailable-server-error");
  for (const s of INVITE_GATE_STATES) assert.match(gateRootId(s), /^auth-invite-/);
});

test("enumeration safety names exactly the three indistinguishable reasons", () => {
  assert.deepEqual([...ENUMERATION_SAFE_REASONS].sort(), ["invalid", "revoked", "unknown"]);
});

test("the one universal back action has one id", () => {
  assert.equal(AUTH_IDS.backToSignIn, "auth-invite-back-to-sign-in");
});
