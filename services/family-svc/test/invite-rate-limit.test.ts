/**
 * Phase 3 (per-tenant quota) — unit tests for checkInviteRateLimit.
 *
 * The limiter is a pure function (time is injected), so these run without a
 * database or HTTP server — no DATABASE_URL gate needed.
 *
 * Covers:
 *   1. The per-tenant ceiling (30/hour) trips even when every invite comes
 *      from a DIFFERENT user, so no single per-user guard ever fires.
 *   2. A second tenant is unaffected by the first tenant's usage.
 *   3. The per-user guard (10/hour) still fires first for a single account.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

test("per-tenant ceiling trips after 30 invites across distinct users in one tenant", async () => {
  const { checkInviteRateLimit, resetInviteRateLimitsForTest } = await import(
    "../src/routes/collaboration.js"
  );
  resetInviteRateLimitsForTest();
  const now = 1_000_000;
  const tenant = "tenant-A";

  // 30 invites, each from a distinct user → per-user guard (10) never fires,
  // but the tenant bucket fills to its 30/hour cap.
  for (let i = 0; i < 30; i++) {
    const r = checkInviteRateLimit(`user-${i}`, tenant, now);
    assert.equal(r.ok, true, `invite ${i} should pass`);
  }
  // 31st invite from a brand-new user is blocked by the TENANT ceiling.
  const blocked = checkInviteRateLimit("user-fresh", tenant, now);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.scope, "tenant");
    assert.equal(blocked.window, "hour");
    assert.ok(blocked.retryAfterMs > 0);
  }

  // A different tenant is independent.
  assert.equal(checkInviteRateLimit("user-fresh", "tenant-B", now).ok, true);

  resetInviteRateLimitsForTest();
});

test("per-user guard still fires first for a single account within a tenant", async () => {
  const { checkInviteRateLimit, resetInviteRateLimitsForTest } = await import(
    "../src/routes/collaboration.js"
  );
  resetInviteRateLimitsForTest();
  const now = 2_000_000;

  for (let i = 0; i < 10; i++) {
    assert.equal(checkInviteRateLimit("solo", "tenant-X", now).ok, true, `invite ${i}`);
  }
  const blocked = checkInviteRateLimit("solo", "tenant-X", now);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.scope, "user");

  resetInviteRateLimitsForTest();
});

test("windows roll over: a fresh hour resets the tenant ceiling", async () => {
  const { checkInviteRateLimit, resetInviteRateLimitsForTest } = await import(
    "../src/routes/collaboration.js"
  );
  resetInviteRateLimitsForTest();
  const t0 = 5_000_000;
  for (let i = 0; i < 30; i++) checkInviteRateLimit(`u-${i}`, "tenant-roll", t0);
  assert.equal(checkInviteRateLimit("u-x", "tenant-roll", t0).ok, false);

  // One hour + 1ms later the hour window resets and invites flow again.
  const t1 = t0 + 60 * 60 * 1000 + 1;
  assert.equal(checkInviteRateLimit("u-x", "tenant-roll", t1).ok, true);

  resetInviteRateLimitsForTest();
});
