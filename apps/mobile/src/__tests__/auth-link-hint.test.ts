/**
 * aivo://signin link-hint machinery + the auth-mode door contract
 * (design spec §2.1; directive Phase 1.4).
 *
 * The hint plumbing is the ONLY channel through which the app's deep-link
 * handler can influence the Login surface, and the door decision is the line
 * between "dual mode has a legacy fallback" and "clerk mode does not". Both
 * are pinned here as pure-function behavior — no component mount, no mocks
 * of React — so a regression fails in milliseconds with a named reason.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  pushSignInLinkHint,
  consumeSignInLinkHint,
  onSignInLinkHint,
  shouldOpenLegacyDoor,
  authProviderMode,
  type SignInLinkHint,
} from "../authProvider.ts";
import { parseDeepLink } from "../linking.ts";

beforeEach(() => {
  // Drain any hint a previous test parked (the store is module-global).
  consumeSignInLinkHint();
  delete process.env.EXPO_PUBLIC_AUTH_PROVIDER;
  delete process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
});

test("a hint pushed before Login mounts is consumed exactly once", () => {
  pushSignInLinkHint({ plan: "pro", method: "legacy" });
  assert.deepEqual(consumeSignInLinkHint(), { plan: "pro", method: "legacy" });
  assert.equal(consumeSignInLinkHint(), null, "second read must be empty — one-shot");
});

test("a hint pushed while Login is mounted is delivered to the subscriber", () => {
  const seen: SignInLinkHint[] = [];
  const unsubscribe = onSignInLinkHint((h) => seen.push(h));
  pushSignInLinkHint({ method: "legacy" });
  assert.deepEqual(seen, [{ method: "legacy" }]);
  unsubscribe();
  pushSignInLinkHint({ plan: "family" });
  assert.equal(seen.length, 1, "after unsubscribe nothing is delivered");
  consumeSignInLinkHint(); // drain the parked one
});

test("unsubscribe is slot-safe: a stale unsubscribe cannot detach a newer subscriber", () => {
  const first = onSignInLinkHint(() => {});
  const seen: SignInLinkHint[] = [];
  onSignInLinkHint((h) => seen.push(h)); // replaces first (single slot)
  first(); // stale — must be a no-op
  pushSignInLinkHint({ method: "legacy" });
  assert.equal(seen.length, 1, "newer subscriber still attached");
});

test("door contract: dual opens the legacy door, legacy and clerk do not", () => {
  const hint = { method: "legacy" as const };
  assert.equal(shouldOpenLegacyDoor(hint, "dual"), true);
  // legacy mode: the card is ALREADY the default surface — the door concept
  // does not apply and must not double-trigger anything.
  assert.equal(shouldOpenLegacyDoor(hint, "legacy"), false);
  // clerk mode: the legacy card does not exist; the hint is inert.
  assert.equal(shouldOpenLegacyDoor(hint, "clerk"), false);
  // No method → never a door, whatever the mode.
  assert.equal(shouldOpenLegacyDoor({}, "dual"), false);
});

test("door contract defaults to the build's own mode", () => {
  process.env.EXPO_PUBLIC_AUTH_PROVIDER = "dual";
  assert.equal(authProviderMode(), "dual");
  assert.equal(shouldOpenLegacyDoor({ method: "legacy" }), true);
  process.env.EXPO_PUBLIC_AUTH_PROVIDER = "clerk";
  assert.equal(shouldOpenLegacyDoor({ method: "legacy" }), false);
});

test("plan and method survive URL parsing end to end", () => {
  const link = parseDeepLink("aivo://signin?plan=pro&method=legacy");
  assert.ok(link && link.kind === "path");
  if (link.kind !== "path") return;
  assert.equal(link.segments[0], "signin");
  // These two query values are the whole hint contract — App.tsx forwards
  // exactly them into pushSignInLinkHint.
  assert.equal(link.query.plan, "pro");
  assert.equal(link.query.method, "legacy");
  // An unknown method value must NOT become a legacy hint.
  const other = parseDeepLink("aivo://signin?method=password");
  assert.ok(other && other.kind === "path");
  if (other.kind === "path") {
    assert.equal(shouldOpenLegacyDoor({ method: other.query.method as never }, "dual"), false);
  }
});
