import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SUBSCRIPTION_LIFECYCLE_STATUSES,
  LIFECYCLE_KEEPS_ACCESS,
  lifecycleToStripeStatus,
  deriveLifecycleStatus,
  isSubscriptionActive,
  isLifecycleStatus,
  type SubscriptionLifecycleStatus,
  type SubscriptionStatus,
} from "../src/index.js";

test("lifecycleToStripeStatus covers every lifecycle state", () => {
  for (const s of SUBSCRIPTION_LIFECYCLE_STATUSES) {
    const mapped = lifecycleToStripeStatus(s);
    assert.equal(typeof mapped, "string");
    assert.ok(mapped.length > 0, `no mapping for ${s}`);
  }
});

test("access truth is preserved through the legacy vocabulary", () => {
  // States that keep access must map to values isSubscriptionActive accepts;
  // states that pause/end access must map to values it rejects. This is the
  // invariant that lets old read paths keep enforcing the new lifecycle.
  for (const s of SUBSCRIPTION_LIFECYCLE_STATUSES) {
    const stored = lifecycleToStripeStatus(s);
    // `paused` is not in the SubscriptionStatus union; plans.ts normalizes it
    // to `inactive` — access off either way.
    const normalized: SubscriptionStatus = stored === "paused" ? "inactive" : stored;
    assert.equal(
      isSubscriptionActive(normalized),
      LIFECYCLE_KEEPS_ACCESS[s],
      `access truth diverged for lifecycle "${s}" (stored "${stored}")`,
    );
  }
});

test("specific store-state mappings", () => {
  assert.equal(lifecycleToStripeStatus("grace_period"), "past_due");
  assert.equal(lifecycleToStripeStatus("billing_retry"), "past_due");
  assert.equal(lifecycleToStripeStatus("on_hold"), "unpaid");
  assert.equal(lifecycleToStripeStatus("paused"), "paused");
  assert.equal(lifecycleToStripeStatus("cancelled_active"), "active");
  assert.equal(lifecycleToStripeStatus("pending_purchase"), "incomplete");
  assert.equal(lifecycleToStripeStatus("revoked"), "canceled");
  assert.equal(lifecycleToStripeStatus("refunded"), "canceled");
  assert.equal(lifecycleToStripeStatus("expired"), "canceled");
});

test("deriveLifecycleStatus projects legacy rows", () => {
  const cases: Array<[string | null, string | null, boolean, SubscriptionLifecycleStatus]> = [
    ["active", null, false, "active"],
    ["active", null, true, "cancelled_active"],
    ["trialing", null, false, "trialing"],
    ["past_due", null, false, "billing_retry"],
    ["unpaid", null, false, "on_hold"],
    ["paused", null, false, "paused"],
    ["incomplete", null, false, "pending_purchase"],
    ["canceled", null, false, "expired"],
    ["incomplete_expired", null, false, "expired"],
    // Rows written before stripe_status existed carry only the legacy enum.
    [null, "ACTIVE", false, "active"],
    [null, "PAST_DUE", false, "billing_retry"],
    [null, "CANCELLED", false, "expired"],
    // Unknown/blank state never invents access.
    [null, null, false, "expired"],
    ["something_new", null, false, "expired"],
  ];
  for (const [stripeStatus, legacy, cape, expected] of cases) {
    assert.equal(
      deriveLifecycleStatus(stripeStatus, legacy, cape),
      expected,
      `deriveLifecycleStatus(${stripeStatus}, ${legacy}, ${cape})`,
    );
  }
});

test("derive → toStripeStatus round-trips are stable for live states", () => {
  // Writing what a rail stores and re-deriving must not oscillate between
  // reads for the states a rail actually writes.
  const stable: SubscriptionLifecycleStatus[] = [
    "active",
    "trialing",
    "cancelled_active",
    "on_hold",
    "paused",
    "pending_purchase",
  ];
  for (const s of stable) {
    const stored = lifecycleToStripeStatus(s);
    const rederived = deriveLifecycleStatus(stored, null, s === "cancelled_active");
    assert.equal(rederived, s, `round-trip for ${s} via "${stored}"`);
  }
});

test("isLifecycleStatus accepts every enum member and rejects noise", () => {
  for (const s of SUBSCRIPTION_LIFECYCLE_STATUSES) assert.ok(isLifecycleStatus(s));
  assert.ok(!isLifecycleStatus("cancelled"));
  assert.ok(!isLifecycleStatus(""));
  assert.ok(!isLifecycleStatus(null));
});
