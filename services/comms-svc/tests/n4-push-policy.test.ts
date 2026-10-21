import { test } from "node:test";
import assert from "node:assert/strict";
import { pushDeliveryDecision } from "../src/lib/push-delivery-policy.js";
const now = new Date("2026-11-01T06:30:00Z");
const base = {
  prefs: {},
  category: "reminders",
  now,
  timezone: "America/Chicago",
  expiresAt: new Date("2026-11-02T06:00Z"),
  todayAttempts: 0,
  relevant: true,
};
test("T10 push and category opt-out cannot be bypassed by urgency", () => {
  assert.equal(
    pushDeliveryDecision({ ...base, prefs: { push: { enabled: false } } })
      .status,
    "suppressed",
  );
  assert.equal(
    pushDeliveryDecision({
      ...base,
      prefs: { push: { sessionReminders: false } },
    }).status,
    "suppressed",
  );
  assert.equal(
    pushDeliveryDecision({ ...base, prefs: { reminders: { push: false } } })
      .status,
    "suppressed",
  );
});
test("T11 obsolete and expired work cannot dispatch", () => {
  assert.equal(
    pushDeliveryDecision({ ...base, relevant: false }).reason,
    "no_longer_relevant",
  );
  assert.equal(
    pushDeliveryDecision({ ...base, expiresAt: now }).reason,
    "expired",
  );
});
test("T12 quiet windows survive repeated DST hours and defer without a backlog burst", () => {
  const prefs = { quietHours: { enabled: true, start: "22:00", end: "07:00" } };
  for (const instant of ["2026-11-01T06:30Z", "2026-11-01T07:30Z"]) {
    const result = pushDeliveryDecision({
      ...base,
      prefs,
      now: new Date(instant),
    });
    assert.equal(result.status, "deferred");
    assert.equal(
      result.nextAttemptAt?.toISOString(),
      "2026-11-01T13:00:00.000Z",
    );
  }
  assert.equal(
    pushDeliveryDecision({
      ...base,
      lastAttemptAt: new Date(now.getTime() - 1000),
    }).reason,
    "recipient_cooldown",
  );
});
