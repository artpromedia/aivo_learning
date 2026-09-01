import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeLaunchState, launchDecisionEvent, type LaunchInput } from "../launch.ts";

const input = (over: Partial<LaunchInput<string, { screen: string }>>): LaunchInput<string, { screen: string }> => ({
  session: null,
  origin: null,
  heldInvite: null,
  restoreOutcome: null,
  online: true,
  ...over,
});

// The nine S5 rows, table form. Each row's landing screen is the decision;
// the landing ROOT ID is owned by the screen itself (doc 09) — no new surface.
test("S5 decision table — all nine launch rows", () => {
  // 1. Cold launch, nothing persisted → sign-in.
  assert.deepEqual(normalizeLaunchState(input({})), { screen: "sign-in" });
  // 2. Valid session, cold restore, restorable trail → restored.
  assert.deepEqual(
    normalizeLaunchState(input({
      session: { valid: true, role: "parent" },
      origin: "cold_restore",
      restoreOutcome: { kind: "restored", nav: { screen: "roster" } },
    })),
    { screen: "restored", nav: { screen: "roster" } },
  );
  // 3. Explicit sign-in (any mechanism) NEVER restores — canonical role home, storage unread.
  for (const origin of ["explicit_password_sign_in", "explicit_pin_sign_in", "explicit_mfa_sign_in", "role_switch"] as const) {
    const d = normalizeLaunchState(input({
      session: { valid: true, role: "learner" },
      origin,
      restoreOutcome: { kind: "restored", nav: { screen: "lesson" } }, // even if a trail exists
    }));
    assert.deepEqual(d, { screen: "role-home", role: "learner", queuedInvite: undefined });
  }
  // 4. Cold restore with nothing/superseded/unavailable/fresh trail → role home.
  for (const kind of ["nothing_persisted", "superseded", "unavailable", "fresh_authority"] as const) {
    assert.equal(
      normalizeLaunchState(input({ session: { valid: true, role: "teacher" }, origin: "cold_restore", restoreOutcome: { kind } })).screen,
      "role-home",
    );
  }
  // 5. No session + held invite → re-probe (never last run's branch).
  assert.deepEqual(
    normalizeLaunchState(input({ heldInvite: { token: "t" } })),
    { screen: "invite-gate", state: "probing" },
  );
  // 6. No session + held invite while OFFLINE → still the probe (it names the offline branch).
  assert.deepEqual(
    normalizeLaunchState(input({ heldInvite: { token: "t" }, online: false })),
    { screen: "invite-gate", state: "probing" },
  );
  // 7. Valid session + held invite → the session WINS; the invite queues.
  assert.deepEqual(
    normalizeLaunchState(input({ session: { valid: true, role: "parent" }, origin: "explicit_password_sign_in", heldInvite: { token: "t" } })),
    { screen: "role-home", role: "parent", queuedInvite: true },
  );
  // 8. Corrupt persistence (either store) → sign-in + one-time note; nothing else wiped.
  assert.deepEqual(normalizeLaunchState(input({ session: "corrupt" })), { screen: "sign-in", note: "persistence-cleared" });
  assert.deepEqual(normalizeLaunchState(input({ heldInvite: "corrupt" })), { screen: "sign-in", note: "persistence-cleared" });
  // 9. Session present but dead → honest recovery, then the sign-out lifecycle.
  assert.deepEqual(
    normalizeLaunchState(input({ session: { valid: false, role: "learner" } })),
    { screen: "recovery", kind: "session-expired" },
  );
});

test("offline changes surface behavior, never the decision shape", () => {
  for (const online of [true, false]) {
    const base = normalizeLaunchState(input({ session: { valid: true, role: "parent" }, origin: "cold_restore", online }));
    assert.equal(base.screen, "role-home");
  }
});

test("the analytics event carries decision facts only — no learner payloads, no tokens", () => {
  const i = input({ session: { valid: true, role: "parent" }, origin: "cold_restore", heldInvite: { token: "SECRET" } });
  const e = launchDecisionEvent(i, normalizeLaunchState(i));
  assert.deepEqual(e, {
    name: "launch_decision",
    origin: "cold_restore",
    decision: "role-home",
    restoreOutcome: "none",
    online: true,
  });
  assert.ok(!JSON.stringify(e).includes("SECRET"));
});
