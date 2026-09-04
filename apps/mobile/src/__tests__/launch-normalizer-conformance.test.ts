import { test } from "node:test";
import assert from "node:assert/strict";
// The canonical S5 normalizer (design/e2e-state-contracts doc 07/08 §5) —
// imported by source path, exactly like the lesson-shell parity suite: the
// node runner resolves no aliases, and the point of THIS file is to pin the
// normalizer to the behaviors the session-lifecycle suites (A–H) enforce on
// the real AppProvider. If either side drifts, one of the two suites fails.
import {
  normalizeLaunchState,
  launchDecisionEvent,
  type LaunchInput,
} from "../../../../packages/ui-state-contracts/src/launch.ts";
import { inviteHoldDisposition } from "../inviteGateModel.ts";

const input = (over: Partial<LaunchInput<string, { screen: string }>>): LaunchInput<string, { screen: string }> => ({
  session: null,
  origin: null,
  heldInvite: null,
  restoreOutcome: null,
  online: true,
  ...over,
});

test("A/B — only cold_restore may restore; every explicit origin lands on the canonical role home", () => {
  for (const origin of ["explicit_password_sign_in", "explicit_pin_sign_in", "explicit_mfa_sign_in", "role_switch"] as const) {
    const d = normalizeLaunchState(input({
      session: { valid: true, role: "parent" },
      origin,
      // Even with a restorable trail on disk, an explicit session never reads it.
      restoreOutcome: { kind: "restored", nav: { screen: "roster" } },
    }));
    assert.deepEqual(d, { screen: "role-home", role: "parent", queuedInvite: undefined });
  }
  const restored = normalizeLaunchState(input({
    session: { valid: true, role: "parent" },
    origin: "cold_restore",
    restoreOutcome: { kind: "restored", nav: { screen: "roster" } },
  }));
  assert.equal(restored.screen, "restored");
});

test("C/E — a superseded or empty or unreadable restore starts at role home, never a stale trail", () => {
  for (const kind of ["superseded", "nothing_persisted", "unavailable", "fresh_authority"] as const) {
    const d = normalizeLaunchState(input({
      session: { valid: true, role: "teacher" },
      origin: "cold_restore",
      restoreOutcome: { kind },
    }));
    assert.equal(d.screen, "role-home");
  }
});

test("G — a held invite re-probes on a signed-out launch and QUEUES behind a valid session", () => {
  // Signed out: the probe names the branch — never last run's outcome.
  assert.deepEqual(
    normalizeLaunchState(input({ heldInvite: { token: "t" } })),
    { screen: "invite-gate", state: "probing" },
  );
  // Signed in: the session wins; the invite never hijacks it.
  const d = normalizeLaunchState(input({
    session: { valid: true, role: "parent" },
    origin: "explicit_password_sign_in",
    heldInvite: { token: "t" },
  }));
  assert.deepEqual(d, { screen: "role-home", role: "parent", queuedInvite: true });
  // …and the disposition model the gate applies on dismissal matches the
  // normalizer's re-probe premise: transient reasons RETAIN the hold.
  for (const r of ["offline", "server_error", "rate_limited"]) assert.equal(inviteHoldDisposition(r), "retain");
  for (const r of ["invalid", "unknown", "expired", "consumed", "revoked"]) assert.equal(inviteHoldDisposition(r), "clear_hold");
});

test("H — corrupt persistence is a sign-in with the one-time note; a dead session is honest recovery", () => {
  assert.deepEqual(normalizeLaunchState(input({ session: "corrupt" })), { screen: "sign-in", note: "persistence-cleared" });
  assert.deepEqual(normalizeLaunchState(input({ heldInvite: "corrupt" })), { screen: "sign-in", note: "persistence-cleared" });
  assert.deepEqual(
    normalizeLaunchState(input({ session: { valid: false, role: "learner" } })),
    { screen: "recovery", kind: "session-expired" },
  );
});

test("the breadcrumb carries decision facts only — never the held token", () => {
  const i = input({ session: { valid: true, role: "parent" }, origin: "cold_restore", heldInvite: { token: "SECRET-TOKEN" } });
  const e = launchDecisionEvent(i, normalizeLaunchState(i));
  assert.equal(e.name, "launch_decision");
  assert.ok(!JSON.stringify(e).includes("SECRET-TOKEN"));
});
