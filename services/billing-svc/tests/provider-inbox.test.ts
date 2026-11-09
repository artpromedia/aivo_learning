/**
 * GL-F04 regression suite: a payment notification that was received but not
 * applied must remain recoverable.
 *
 * The pre-fix shape on all three rails was: insert the provider key,
 * dispatch, then stamp processed_at or error — and acknowledge every
 * redelivery whose key already existed WITHOUT consulting processed_at. Each
 * scenario below is one of the ways that lost an event permanently.
 *
 *   | scenario                          | pre-fix behaviour      | required        |
 *   |-----------------------------------|------------------------|-----------------|
 *   | dispatch fails, provider retries  | "duplicate", 200, lost | retried         |
 *   | crash after insert, before handler| "duplicate", 200, lost | lease steal     |
 *   | duplicate of an APPLIED event     | 200 duplicate          | 200, no re-work |
 *   | concurrent delivery, live lease   | both dispatch          | one dispatches  |
 *   | idempotency insert itself fails   | processed anyway       | 503, no effect  |
 *   | attempts exhausted                | retried forever        | dead-letter     |
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stripeWebhookEvents } from "@aivo/db";
import {
  DEFAULT_INBOX_CONFIG,
  backoffFor,
  claimEvent,
  dueForReplay,
  inboxHealth,
  markApplied,
  markFailed,
  sanitizeError,
} from "../src/lib/provider-inbox.js";
import { STRIPE_INBOX } from "../src/lib/provider-inbox-rails.js";
import { makeInboxDb, type InboxFakeDb } from "./helpers/inbox-fake-db.js";

const EVENT = "evt_1JZabcDEF";
const VALUES = { id: EVENT, type: "customer.subscription.updated" };

let db: InboxFakeDb;
let clock: Date;
const config = () => ({ now: () => clock, retryBaseMs: 1_000, maxAttempts: 3 });

beforeEach(() => {
  db = makeInboxDb();
  clock = new Date("2026-09-15T12:00:00Z");
});

const row = () => db.rows(stripeWebhookEvents)[0];
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

// ── the happy path establishes the baseline ─────────────────────────────────

test("first delivery claims the event and applies it", async () => {
  const claim = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(claim.decision, "process");
  assert.equal(claim.attempt, 1);
  // The row is claimed with a LIVE lease — never a window where it exists
  // un-owned and un-processed.
  assert.equal(row().status, "processing");
  assert.equal(row().leaseOwner, claim.leaseOwner);

  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT, claim.leaseOwner, config()), true);
  assert.equal(row().status, "applied");
  assert.ok(row().processedAt instanceof Date);
  assert.equal(row().leaseOwner, null);
});

test("a redelivery of an APPLIED event is a no-op, not re-work", async () => {
  const first = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  await markApplied(db, STRIPE_INBOX, EVENT, first.leaseOwner, config());

  const second = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(second.decision, "already_applied");
  assert.equal(db.rows(stripeWebhookEvents).length, 1);
});

// ── the defect: a failed dispatch was acknowledged forever ──────────────────

test("a FAILED dispatch is retried on redelivery — the core F04 defect", async () => {
  const first = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  const failure = await markFailed(
    db,
    STRIPE_INBOX,
    EVENT,
    first.leaseOwner,
    new Error("entitlement write failed"),
    first.attempt,
    config(),
  );
  assert.equal(failure.status, "retryable");
  assert.equal(row().status, "retryable");
  // The legacy `error` column stays populated so existing operator queries
  // and the reconciliation job keep working unchanged.
  assert.match(row().error, /entitlement write failed/);

  // Pre-fix, THIS returned "duplicate" and the work was never done.
  const second = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(second.decision, "process");
  assert.equal(second.attempt, 2);

  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT, second.leaseOwner, config()), true);
  assert.equal(row().status, "applied");
});

test("a crash after the claim is recovered once the lease expires", async () => {
  // The worker claims and then dies: no markApplied, no markFailed, just a
  // `processing` row with a lease nobody will ever release.
  const dead = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(dead.decision, "process");

  // While the lease is LIVE, a concurrent delivery must not dispatch.
  const tooSoon = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(tooSoon.decision, "in_progress");

  // Once it expires, the next delivery steals it. Pre-fix this row was a
  // permanent "duplicate".
  advance(DEFAULT_INBOX_CONFIG.leaseMs + 1_000);
  const stolen = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(stolen.decision, "process");
  assert.equal(stolen.attempt, 2);
  assert.notEqual(stolen.leaseOwner, dead.leaseOwner);
});

test("the dead worker cannot mark the event applied after its lease was stolen", async () => {
  const dead = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  advance(DEFAULT_INBOX_CONFIG.leaseMs + 1_000);
  const live = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(live.decision, "process");

  // A zombie write from the old worker would hide the new worker's outcome.
  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT, dead.leaseOwner, config()), false);
  assert.equal(row().status, "processing");
  // The live owner's write does land.
  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT, live.leaseOwner, config()), true);
  assert.equal(row().status, "applied");
});

test("two concurrent first deliveries: exactly one dispatches", async () => {
  const [a, b] = await Promise.all([
    claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config()),
    claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config()),
  ]);
  const decisions = [a.decision, b.decision].sort();
  assert.deepEqual(decisions, ["in_progress", "process"]);
  assert.equal(db.rows(stripeWebhookEvents).length, 1);
});

test("two concurrent RETRY claims: exactly one steals the row", async () => {
  const first = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  await markFailed(db, STRIPE_INBOX, EVENT, first.leaseOwner, new Error("x"), 1, config());

  const [a, b] = await Promise.all([
    claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config()),
    claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config()),
  ]);
  // The conditional steal is what makes this safe: the loser sees the state
  // it read is gone and backs off.
  const processed = [a, b].filter((c) => c.decision === "process");
  assert.equal(processed.length, 1);
});

// ── attempts, backoff, dead-letter ─────────────────────────────────────────

test("attempts are capped and the row is dead-lettered, not retried forever", async () => {
  // maxAttempts: 3 from config().
  for (let i = 1; i <= 3; i += 1) {
    const claim = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
    assert.equal(claim.decision, "process", `attempt ${i} should dispatch`);
    assert.equal(claim.attempt, i);
    const outcome = await markFailed(
      db,
      STRIPE_INBOX,
      EVENT,
      claim.leaseOwner,
      new Error("still broken"),
      claim.attempt,
      config(),
    );
    if (i < 3) {
      assert.equal(outcome.status, "retryable");
      assert.ok(outcome.nextAttemptAt instanceof Date);
      // Wait out the backoff so the next claim is eligible.
      advance(backoffFor(i, config()) + 1);
    } else {
      assert.equal(outcome.status, "dead_letter");
      assert.equal(outcome.nextAttemptAt, null);
    }
  }
  assert.equal(row().status, "dead_letter");

  // A further redelivery is acknowledged as dead-lettered: the provider
  // cannot fix this by hammering, and an operator now owns it.
  const after = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal(after.decision, "dead_letter");
});

test("backoff grows and is capped", () => {
  assert.equal(backoffFor(1, { backoffBaseMs: 1_000, maxBackoffMs: 10_000 }), 1_000);
  assert.equal(backoffFor(2, { backoffBaseMs: 1_000, maxBackoffMs: 10_000 }), 2_000);
  assert.equal(backoffFor(4, { backoffBaseMs: 1_000, maxBackoffMs: 10_000 }), 8_000);
  // Capped, so a long outage does not park an event for days.
  assert.equal(backoffFor(20, { backoffBaseMs: 1_000, maxBackoffMs: 10_000 }), 10_000);
});

// ── the inbox must not become where credentials accumulate ─────────────────

test("failure text is sanitized before it is written to the row", () => {
  const dirty = new Error(
    "stripe error for sk_live_abcdefghijklmnopqrstuvwxyz using token tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdef",
  );
  const clean = sanitizeError(dirty);
  assert.ok(!clean.includes("sk_live_abcdefghijklmnopqrstuvwxyz"));
  assert.ok(!clean.includes("tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdef"));
  assert.match(clean, /\[redacted\]/);
});

test("sanitized failure text is bounded", () => {
  assert.ok(sanitizeError(new Error("x".repeat(5_000))).length <= 500);
});

// ── replay eligibility ─────────────────────────────────────────────────────

test("dueForReplay finds retryable-and-due rows and abandoned leases", async () => {
  // A retryable row whose backoff has NOT elapsed is not yet due.
  const claim = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  await markFailed(db, STRIPE_INBOX, EVENT, claim.leaseOwner, new Error("x"), 1, config());
  assert.equal((await dueForReplay(db, STRIPE_INBOX, 10, config())).length, 0);

  advance(backoffFor(1, config()) + 1);
  assert.equal((await dueForReplay(db, STRIPE_INBOX, 10, config())).length, 1);
});

test("dueForReplay picks up a processing row whose lease expired", async () => {
  await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  assert.equal((await dueForReplay(db, STRIPE_INBOX, 10, config())).length, 0);
  advance(DEFAULT_INBOX_CONFIG.leaseMs + 1);
  const due = await dueForReplay(db, STRIPE_INBOX, 10, config());
  assert.equal(due.length, 1);
  assert.equal(due[0].id, EVENT);
});

test("an APPLIED row is never due for replay", async () => {
  const claim = await claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config());
  await markApplied(db, STRIPE_INBOX, EVENT, claim.leaseOwner, config());
  advance(7 * 24 * 60 * 60_000);
  assert.equal((await dueForReplay(db, STRIPE_INBOX, 10, config())).length, 0);
});

// ── operator visibility ────────────────────────────────────────────────────

test("inboxHealth counts each state and names the oldest unapplied event", async () => {
  const applied = await claimEvent(db, STRIPE_INBOX, "evt_applied", { id: "evt_applied", type: "t" }, config());
  await markApplied(db, STRIPE_INBOX, "evt_applied", applied.leaseOwner, config());

  const failed = await claimEvent(db, STRIPE_INBOX, "evt_failed", { id: "evt_failed", type: "t" }, config());
  await markFailed(db, STRIPE_INBOX, "evt_failed", failed.leaseOwner, new Error("x"), 1, config());

  await claimEvent(db, STRIPE_INBOX, "evt_stuck", { id: "evt_stuck", type: "t" }, config());
  advance(DEFAULT_INBOX_CONFIG.leaseMs + 1);

  const health = await inboxHealth(db, STRIPE_INBOX, config());
  assert.equal(health.rail, "stripe");
  assert.equal(health.applied, 1);
  assert.equal(health.retryable, 1);
  assert.equal(health.processing, 1);
  // An abandoned lease is separately visible — it is the shape a crashed
  // worker leaves, and an operator should be able to see it as such.
  assert.equal(health.staleLeases, 1);
  assert.ok(health.oldestUnappliedAt instanceof Date);
});

// ── the claim must fail CLOSED ─────────────────────────────────────────────

test("an inbox write failure surfaces as an error, never a silent pass", async () => {
  db.failNext(stripeWebhookEvents, "insert", new Error("connection reset"));
  await assert.rejects(
    () => claimEvent(db, STRIPE_INBOX, EVENT, VALUES, config()),
    /connection reset/,
  );
  // Nothing was recorded, so the route answers 503 and the provider retries.
  // The pre-fix code caught this and processed the event ANYWAY, applying an
  // effect with no durable record that it had happened.
  assert.equal(db.rows(stripeWebhookEvents).length, 0);
});
