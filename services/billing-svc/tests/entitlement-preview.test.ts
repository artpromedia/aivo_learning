/**
 * F7 — entitlement-effect preview (pure; no database).
 *
 *   expand / extend / revise / pause / end / seat reduction previews over
 *   fake entitlement rows; destructive flag; learnersAffected is a count;
 *   digest determinism; the computation performs no writes (it only ever
 *   receives plain rows) and validation uses the programme envelope.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RETENTION_RULE,
  canonicalJson,
  computeEntitlementPreview,
  validatePreviewBody,
  type EntitlementRows,
} from "../src/lib/entitlement-preview.js";

const NOW = new Date("2026-10-16T12:00:00.000Z");
const TENANT = "11111111-1111-4111-8111-111111111111";
const DAY = 86_400_000;

function rows(overrides: Partial<EntitlementRows> = {}): EntitlementRows {
  return {
    tenant: { id: TENANT, seatLimit: 50, licensingTier: "enterprise", status: "active" },
    subscription: {
      id: "22222222-2222-4222-8222-222222222222",
      plan: "enterprise",
      status: "ACTIVE",
      currentPeriodEnd: new Date(NOW.getTime() + 20 * DAY),
    },
    contract: null,
    seatsUsed: 32,
    seatsUsedSource: "learners(count)",
    ...overrides,
  };
}

test("expand: seat limit rises, nothing destructive, no one affected", () => {
  const p = computeEntitlementPreview({ rows: rows(), outcome: "expand", proposed: { seatLimit: 80 }, now: NOW });
  assert.equal(p.before.seatLimit, 50);
  assert.equal(p.after.seatLimit, 80);
  assert.equal(p.before.seatsUsed, 32);
  assert.equal(p.before.status, "active");
  assert.equal(p.after.periodEnd, p.before.periodEnd);
  assert.equal(p.learnersAffected, 0);
  assert.equal(p.accessLossAt, null);
  assert.equal(p.destructive, false);
  assert.equal(p.retentionRule, RETENTION_RULE);
  assert.match(p.digest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(p.asOf, NOW.toISOString());
  assert.equal(typeof p.learnersAffected, "number");
});

test("extend: period end moves by extendDays from the current end; an ended period restarts from now", () => {
  const p = computeEntitlementPreview({ rows: rows(), outcome: "extend", proposed: { extendDays: 90 }, now: NOW });
  assert.equal(p.after.periodEnd, new Date(NOW.getTime() + 110 * DAY).toISOString());
  assert.equal(p.after.seatLimit, 50);
  assert.equal(p.destructive, false);

  const expired = computeEntitlementPreview({
    rows: rows({ subscription: { id: "s", plan: "enterprise", status: "ACTIVE", currentPeriodEnd: new Date(NOW.getTime() - 5 * DAY) } }),
    outcome: "extend",
    proposed: { extendDays: 30 },
    now: NOW,
  });
  assert.equal(expired.before.status, "expired", "a row past its period end grants nothing (read-time expiry)");
  assert.equal(expired.after.status, "active");
  assert.equal(expired.after.periodEnd, new Date(NOW.getTime() + 30 * DAY).toISOString());
  assert.ok(expired.warnings.some((w) => /already ended/.test(w)));
});

test("revise: seat reduction below seats used is destructive and counts the affected seats", () => {
  const p = computeEntitlementPreview({ rows: rows(), outcome: "revise", proposed: { seatLimit: 20 }, now: NOW });
  assert.equal(p.destructive, true);
  assert.equal(p.learnersAffected, 12);
  assert.equal(p.accessLossAt, NOW.toISOString());
  assert.ok(p.warnings.some((w) => /below the 32 seats in use/.test(w)));

  const safe = computeEntitlementPreview({ rows: rows(), outcome: "revise", proposed: { seatLimit: 40, planId: "enterprise" }, now: NOW });
  assert.equal(safe.destructive, false);
  assert.equal(safe.learnersAffected, 0);
  assert.equal(safe.after.seatLimit, 40);
});

test("pause and end are always destructive; end sets the period end to now", () => {
  const pause = computeEntitlementPreview({ rows: rows(), outcome: "pause", proposed: {}, now: NOW });
  assert.equal(pause.destructive, true);
  assert.equal(pause.after.status, "paused");
  assert.equal(pause.after.periodEnd, pause.before.periodEnd);
  assert.equal(pause.learnersAffected, 32);
  assert.equal(pause.accessLossAt, NOW.toISOString());

  const end = computeEntitlementPreview({ rows: rows(), outcome: "end", proposed: {}, now: NOW });
  assert.equal(end.destructive, true);
  assert.equal(end.after.status, "ended");
  assert.equal(end.after.periodEnd, NOW.toISOString());
  assert.equal(end.learnersAffected, 32);
  assert.equal(end.retentionRule, RETENTION_RULE);
});

test("contract fallback: no subscription row ⇒ seat limit and period end come from the enterprise contract, with warnings", () => {
  const p = computeEntitlementPreview({
    rows: rows({
      tenant: { id: TENANT, seatLimit: null, licensingTier: null, status: "active" },
      subscription: null,
      contract: { id: "c", seatLimit: 25, status: "active", endsAt: new Date(NOW.getTime() + 10 * DAY), graceEndsAt: null },
    }),
    outcome: "expand",
    proposed: { seatLimit: 60 },
    now: NOW,
  });
  assert.equal(p.before.seatLimit, 25);
  assert.equal(p.before.periodEnd, new Date(NOW.getTime() + 10 * DAY).toISOString());
  assert.equal(p.before.status, "active");
  assert.ok(p.warnings.some((w) => /enterprise contract/.test(w)));

  const none = computeEntitlementPreview({ rows: rows({ subscription: null, contract: null }), outcome: "extend", proposed: { extendDays: 7 }, now: NOW });
  assert.equal(none.before.status, "none");
  assert.equal(none.before.periodEnd, null);
  assert.equal(none.after.periodEnd, new Date(NOW.getTime() + 7 * DAY).toISOString());
});

test("digest is deterministic over outcome + proposed + before + after and changes with any of them", () => {
  const a = computeEntitlementPreview({ rows: rows(), outcome: "extend", proposed: { extendDays: 30, seatLimit: 50 }, now: NOW });
  const b = computeEntitlementPreview({ rows: rows(), outcome: "extend", proposed: { seatLimit: 50, extendDays: 30 }, now: NOW });
  assert.equal(a.digest, b.digest, "proposal key order does not matter");
  const later = computeEntitlementPreview({ rows: rows(), outcome: "extend", proposed: { extendDays: 30, seatLimit: 50 }, now: new Date(NOW.getTime() + 1000) });
  assert.equal(later.digest, a.digest, "the clock is not part of the digest while the period end is in the future");
  const other = computeEntitlementPreview({ rows: rows(), outcome: "extend", proposed: { extendDays: 31, seatLimit: 50 }, now: NOW });
  assert.notEqual(other.digest, a.digest);
  const otherOutcome = computeEntitlementPreview({ rows: rows(), outcome: "revise", proposed: { extendDays: 30, seatLimit: 50 }, now: NOW });
  assert.notEqual(otherOutcome.digest, a.digest);
  assert.equal(canonicalJson({ b: 1, a: [{ d: 2, c: 1 }], u: undefined }), '{"a":[{"c":1,"d":2}],"b":1}');
});

test("no writes: the computation never touches its input rows and the output holds counts only", () => {
  const input = rows();
  const snapshot = JSON.stringify(input);
  const p = computeEntitlementPreview({ rows: input, outcome: "end", proposed: {}, now: NOW });
  assert.equal(JSON.stringify(input), snapshot);
  assert.ok(!/learnerId|learner_id/.test(JSON.stringify(p)));
});

test("validation: outcome and proposal fields are checked with field issues", () => {
  const bad = validatePreviewBody({ outcome: "delete", proposed: { seatLimit: -1, extendDays: 0, planId: "bad plan!" } });
  assert.equal(bad.outcome, undefined);
  assert.deepEqual(
    bad.fields.map((f) => f.field).sort(),
    ["outcome", "proposed.extendDays", "proposed.planId", "proposed.seatLimit"],
  );
  const ok = validatePreviewBody({ outcome: "extend", proposedEntitlement: { extendDays: 30 } });
  assert.equal(ok.fields.length, 0);
  assert.equal(ok.outcome, "extend");
  assert.deepEqual(ok.proposed, { extendDays: 30 });
});

test("C3: a proposed plan change warns with what the plan-change route does, not the retired 'stored plan only' rule", async () => {
  const p = computeEntitlementPreview({ rows: rows(), outcome: "revise", proposed: { planId: "pro" }, now: NOW });
  const planWarnings = p.warnings.filter((w) => /plan change/.test(w));
  assert.equal(planWarnings.length, 1);
  const [w] = planWarnings;
  assert.doesNotMatch(w, /stored plan only/);
  assert.match(w, /provider_price_required/);
  assert.match(w, /409/);
  assert.match(w, /503/);
  assert.match(w, /404/);
  // The codes in the warning are the ones the route sends.
  const { readFileSync } = await import("node:fs");
  const seats = readFileSync(new URL("../src/routes/seats.ts", import.meta.url), "utf8");
  for (const code of ["provider_price_required", "subscription_not_found", "provider_unconfigured"]) {
    assert.ok(seats.includes(`"${code}"`), `routes/seats.ts still sends ${code}`);
  }
  // Same plan: no warning.
  const same = computeEntitlementPreview({ rows: rows(), outcome: "revise", proposed: { planId: "enterprise" }, now: NOW });
  assert.equal(same.warnings.some((x) => /plan change/.test(x)), false);
});
