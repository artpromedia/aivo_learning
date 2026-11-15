/**
 * X13: the reader the Speech Buddy hard-flag queue never had
 * (lib/safety-hard-flag.ts runSafetyQueueResendOnce, the
 * comms.safety-queue-resend job). Before X13 the route wrote a JSON file
 * nothing read, so a queued flag paged no one. These cases pin:
 *
 *   - a hard flag whose every send failed is queued by the route, and the
 *     next run pages the moderator with it and marks it sent (once: a second
 *     run sends nothing);
 *   - a re-send that fails stays unsent and is retried with backoff;
 *   - nothing is ever sent to a placeholder or local moderator address, or
 *     with no moderator at all: the flag stays queued;
 *   - an ops alert fires while a flag stays unsent past the bound, names no
 *     correlation id, learner hash or address, and re-alerts only after the
 *     re-alert interval; a failed page is retried on the next run;
 *   - a claimed row whose sender died before marking it (a pod restart
 *     mid-send) comes due again when its lease runs out;
 *   - a queue that cannot be read fails the run and raises an ops alert.
 *
 * No database: the in-memory store twin (MemorySafetyQueueStore) and an
 * injected sender and pager. The Postgres store is pinned against a real
 * database in safety-hard-flag-queue-pg.test.ts. Synthetic data only.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const INTERNAL_TOKEN = "x13-resend-internal-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;

const { MemorySafetyQueueStore } = await import("../src/lib/safety-queue.js");
const {
  runSafetyQueueResendOnce,
  moderatorPageDedupeKey,
  resendBackoffMs,
  resetSafetyQueueResendStateForTest,
} = await import("../src/lib/safety-hard-flag.js");

const MODERATOR = "oncall-x13@aivo-safety-oncall.org";
const ENV = { NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR };

function entry(overrides: Record<string, unknown> = {}) {
  return {
    correlationId: `x13-${crypto.randomBytes(4).toString("hex")}`,
    category: "self_harm",
    severity: "hard",
    ageBand: "8-10",
    learnerIdHash: "a".repeat(64),
    raisedAt: "2026-11-15T00:00:00.000Z",
    reason: "send_failed" as const,
    ...overrides,
  };
}

function recorder(fail = false) {
  const sends: Array<Record<string, string>> = [];
  return {
    sends,
    send: async (o: any) => {
      if (fail) throw new Error("synthetic send failure");
      sends.push(o);
      return { messageId: `m-${sends.length}`, status: "queued" };
    },
  };
}

function pager(fail = false) {
  const pages: Array<Record<string, any>> = [];
  return {
    pages,
    page: async (p: any) => {
      if (fail) throw new Error("synthetic pager failure");
      pages.push(p);
      return { delivered: true, queued: false };
    },
  };
}

beforeEach(() => resetSafetyQueueResendStateForTest());

test("route: every send fails → queued; the next run pages the moderator once and marks it sent", async () => {
  const store = new MemorySafetyQueueStore();
  const { setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  // An outbox whose every insert fails: no send is accepted.
  const failingDb = {
    execute: async () => {
      throw new Error("synthetic outbox failure");
    },
    transaction: async (run: (tx: any) => Promise<unknown>) =>
      run({
        execute: async () => ({ rows: [] }),
        insert: () => ({ values: (row: any) => ({ returning: async () => [row] }) }),
      }),
  };
  const saved = { NODE_ENV: process.env.NODE_ENV, SAFETY_MODERATOR_EMAIL: process.env.SAFETY_MODERATOR_EMAIL };
  process.env.NODE_ENV = "production";
  process.env.SAFETY_MODERATOR_EMAIL = MODERATOR;
  setSafetyQueueStore(store);
  setEmailOutboxDb(failingDb);
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, failingDb as any);
  await app.ready();
  try {
    const flag = entry();
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/internal/speech-buddy-safety",
      headers: { "x-internal-key": INTERNAL_TOKEN },
      payload: { ...flag, reason: undefined, to: "guardian-x13@aivo-guardian-x13.org" },
    });
    assert.equal(res.statusCode, 202, res.body);
    assert.equal(res.json().status, "queued");
    const row = store.byCorrelationId(flag.correlationId);
    assert.ok(row, "the flag is in the durable queue");
    assert.equal(row.sentAt, null);

    const r = recorder();
    const outcome = await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
    assert.deepEqual(outcome, { status: "ok", sent: 1, failed: 0 });
    assert.equal(r.sends.length, 1);
    assert.equal(r.sends[0].to, MODERATOR);
    assert.equal(r.sends[0].dedupeKey, moderatorPageDedupeKey(flag.correlationId));
    assert.match(r.sends[0].textBody, new RegExp(flag.correlationId));
    assert.match(r.sends[0].textBody, /NO transcript text/);
    assert.ok(store.byCorrelationId(flag.correlationId)?.sentAt, "marked sent");

    const again = await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
    assert.deepEqual(again, { status: "ok", sent: 0, failed: 0 });
    assert.equal(r.sends.length, 1, "a sent flag is never paged again");
  } finally {
    await app.close();
    setSafetyQueueStore(null);
    setEmailOutboxDb(null);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("a failing re-send leaves the flag unsent and retries it after the backoff", async () => {
  const store = new MemorySafetyQueueStore();
  const flag = entry();
  await store.enqueue(flag);
  const outcome = await runSafetyQueueResendOnce(null, { store, send: recorder(true).send, env: ENV });
  assert.deepEqual(outcome, { status: "partial", sent: 0, failed: 1 });
  const row = store.byCorrelationId(flag.correlationId)!;
  assert.equal(row.sentAt, null);
  assert.match(String(row.lastError), /synthetic send failure/);
  const retryAt = store.nextAttempt.get(row.id)!;
  assert.ok(retryAt > Date.now() + resendBackoffMs(1) - 5_000, "retried after the backoff, not at once");

  // Not due yet: the next run sends nothing.
  const r = recorder();
  await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
  assert.equal(r.sends.length, 0);
  // Due again: it is paged.
  store.nextAttempt.set(row.id, 0);
  await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
  assert.equal(r.sends.length, 1);
  assert.ok(store.byCorrelationId(flag.correlationId)?.sentAt);
  assert.equal(resendBackoffMs(1), 60_000);
  assert.equal(resendBackoffMs(30), 15 * 60_000);
});

test("never sent to a placeholder, local or missing moderator: the flag stays queued", async () => {
  for (const env of [
    { NODE_ENV: "production" },
    { NODE_ENV: "development" }, // safetyModeratorEmail() falls back to safety@localhost here
    { NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: "safety@aivo.local" },
    { NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: "safety@example.com" },
    { NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: "not-an-address" },
  ]) {
    const store = new MemorySafetyQueueStore();
    const flag = entry({ reason: "moderator_unconfigured" });
    await store.enqueue(flag);
    const r = recorder();
    const outcome = await runSafetyQueueResendOnce(null, { store, send: r.send, env });
    assert.deepEqual(r.sends, [], JSON.stringify(env));
    assert.equal(outcome.sent, 0);
    assert.equal(store.byCorrelationId(flag.correlationId)?.sentAt, null);
    assert.equal(store.byCorrelationId(flag.correlationId)?.attempts, 0, "not even claimed");
  }
});

test("ops alert: fires while a flag stays unsent past the bound, without identifiers, and re-alerts on its interval", async () => {
  const store = new MemorySafetyQueueStore();
  const flag = entry({ reason: "moderator_unconfigured" });
  await store.enqueue(flag);
  const p = pager();
  const env = { NODE_ENV: "production" }; // no moderator: nothing can be re-sent
  const t0 = Date.now();

  // Inside the bound: no alert.
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, now: () => new Date(t0 + 60_000) });
  assert.equal(p.pages.length, 0);

  // Past the default 15-minute bound: one critical alert.
  const t1 = t0 + 16 * 60_000;
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, now: () => new Date(t1) });
  assert.equal(p.pages.length, 1);
  const alert = p.pages[0];
  assert.equal(alert.severity, "critical");
  assert.equal(alert.context.unsentPastBound, 1);
  assert.equal(alert.context.moderatorConfigured, false);
  assert.deepEqual(alert.context.queueIds, [store.byCorrelationId(flag.correlationId)!.id]);
  const wire = JSON.stringify(alert);
  assert.ok(!wire.includes(flag.correlationId), "no correlation id");
  assert.ok(!wire.includes(flag.learnerIdHash), "no learner hash");
  assert.doesNotMatch(wire, /@/, "no address");

  // Still unsent a few minutes later: not re-paged inside the re-alert interval…
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, now: () => new Date(t1 + 5 * 60_000) });
  assert.equal(p.pages.length, 1);
  // …but paged again once it has passed.
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, now: () => new Date(t1 + 61 * 60_000) });
  assert.equal(p.pages.length, 2);

  // The bound is configurable.
  const store2 = new MemorySafetyQueueStore();
  await store2.enqueue(entry());
  const p2 = pager();
  await runSafetyQueueResendOnce(null, {
    store: store2,
    page: p2.page,
    env: { NODE_ENV: "production", SAFETY_QUEUE_OPS_ALERT_AFTER_MS: "1000" },
    now: () => new Date(Date.now() + 2_000),
  });
  assert.equal(p2.pages.length, 1);
});

test("ops alert: a failed page is not recorded, so the next run pages again", async () => {
  const store = new MemorySafetyQueueStore();
  const flag = entry();
  await store.enqueue(flag);
  const env = { NODE_ENV: "production" };
  const later = () => new Date(Date.now() + 20 * 60_000);
  await runSafetyQueueResendOnce(null, { store, page: pager(true).page, env, now: later });
  assert.equal(store.byCorrelationId(flag.correlationId)?.opsAlertedAt, null);
  const p = pager();
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, now: later });
  assert.equal(p.pages.length, 1);
});

test("restart safety: a flag claimed by a sender that died before marking it comes due again after its lease", async () => {
  const store = new MemorySafetyQueueStore();
  const flag = entry();
  await store.enqueue(flag);
  // The dying replica: claims the row (lease 2 min) and never marks it.
  const claimed = await store.claimDue(10, 2 * 60_000);
  assert.equal(claimed.length, 1);

  // Inside the lease another run does not double-page.
  const r = recorder();
  await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
  assert.equal(r.sends.length, 0);

  // Lease over: the flag is paged — under the same dedupe key the dead
  // replica used, so an outbox row it did write is not duplicated.
  store.nextAttempt.set(claimed[0].id, Date.now() - 1);
  await runSafetyQueueResendOnce(null, { store, send: r.send, env: ENV });
  assert.equal(r.sends.length, 1);
  assert.equal(r.sends[0].dedupeKey, moderatorPageDedupeKey(flag.correlationId));
  assert.ok(store.byCorrelationId(flag.correlationId)?.sentAt);
});

test("an unreadable queue fails the run and raises an ops alert (throttled)", async () => {
  const broken: any = {
    claimDue: async () => {
      throw new Error("synthetic db down");
    },
    overdue: async () => {
      throw new Error("synthetic db down");
    },
  };
  const p = pager();
  await assert.rejects(runSafetyQueueResendOnce(null, { store: broken, page: p.page, env: ENV }), /synthetic db down/);
  assert.equal(p.pages.length, 1);
  assert.equal(p.pages[0].severity, "critical");
  assert.match(p.pages[0].title, /unreadable/);
  await assert.rejects(runSafetyQueueResendOnce(null, { store: broken, page: p.page, env: ENV }));
  assert.equal(p.pages.length, 1, "not re-paged every minute");
});

test("a moderator page the email outbox dead-lettered raises a critical ops alert until it is retried", async () => {
  // A queue row is marked sent once its page is in the durable outbox, and
  // the route's own pages never reach the queue. A page the provider then
  // refused for good was lost silently: nothing alerted.
  const store = new MemorySafetyQueueStore();
  const env = { NODE_ENV: "production" };
  let dead = [{ id: "11111111-1111-4111-8111-111111111111", failedAt: new Date("2026-11-15T00:00:00Z") }];
  const deadLetteredModeratorPages = async () => dead;
  const p = pager();
  const t0 = Date.now();
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0) });
  assert.equal(p.pages.length, 1);
  assert.equal(p.pages[0].severity, "critical");
  assert.match(p.pages[0].title, /dead-lettered/);
  assert.deepEqual(p.pages[0].context.outboxIds, [dead[0].id]);
  assert.doesNotMatch(JSON.stringify(p.pages[0]), /@/, "no address");

  // Inside the re-alert interval: not re-paged every minute…
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 60_000) });
  assert.equal(p.pages.length, 1);
  // …a newly dead-lettered page is paged at once…
  dead = [...dead, { id: "22222222-2222-4222-8222-222222222222", failedAt: new Date("2026-11-15T00:05:00Z") }];
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 120_000) });
  assert.equal(p.pages.length, 2);
  assert.deepEqual(p.pages[1].context.outboxIds, [dead[1].id]);
  // …the still-dead first one re-alerts after the interval…
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 61 * 60_000) });
  assert.equal(p.pages.length, 3);
  assert.deepEqual(p.pages[2].context.outboxIds, [dead[0].id]);
  // …and once both were retried (no longer dead_letter) nothing pages.
  dead = [];
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 200 * 60_000) });
  assert.equal(p.pages.length, 3);
});

test("a failed dead-letter page is not recorded, so the next run pages again", async () => {
  const store = new MemorySafetyQueueStore();
  const env = { NODE_ENV: "production" };
  const deadLetteredModeratorPages = async () => [{ id: "33333333-3333-4333-8333-333333333333", failedAt: new Date() }];
  await runSafetyQueueResendOnce(null, { store, page: pager(true).page, env, deadLetteredModeratorPages });
  const p = pager();
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages });
  assert.equal(p.pages.length, 1);
});

test("a dead-lettered admin safety alert email raises the same critical ops alert, under its own title (P1 review)", async () => {
  // The outbox dead-lettered safety_alert mail (tutor safety flags to the
  // safety admins) with only a log line; only moderator pages were paged.
  const store = new MemorySafetyQueueStore();
  const env = { NODE_ENV: "production" };
  const moderatorPage = { id: "44444444-4444-4444-8444-444444444444", failedAt: new Date("2026-11-15T01:00:00Z") };
  const adminAlert = {
    id: "55555555-5555-4555-8555-555555555555",
    failedAt: new Date("2026-11-15T01:05:00Z"),
    category: "safety_alert" as const,
  };
  let dead: any[] = [adminAlert];
  const deadLetteredModeratorPages = async () => dead;
  const p = pager();
  const t0 = Date.now();
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0) });
  assert.equal(p.pages.length, 1);
  assert.equal(p.pages[0].severity, "critical");
  assert.match(p.pages[0].title, /safety alert email dead-lettered/i);
  assert.deepEqual(p.pages[0].context.outboxIds, [adminAlert.id]);
  assert.equal(p.pages[0].context.category, "safety_alert");
  assert.doesNotMatch(JSON.stringify(p.pages[0]), /@/, "no address");

  // A moderator page dead-lettered next is its own alert; the admin alert is not re-paged inside the interval.
  dead = [adminAlert, moderatorPage];
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 60_000) });
  assert.equal(p.pages.length, 2);
  assert.match(p.pages[1].title, /moderator page dead-lettered/);
  assert.deepEqual(p.pages[1].context.outboxIds, [moderatorPage.id]);

  // After the interval both re-alert, one alert each; once retried, nothing pages.
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 62 * 60_000) });
  assert.equal(p.pages.length, 4);
  assert.deepEqual(p.pages.slice(2).map((x) => x.context.category).sort(), ["safety_alert", "speech_buddy_safety"]);
  dead = [];
  await runSafetyQueueResendOnce(null, { store, page: p.page, env, deadLetteredModeratorPages, now: () => new Date(t0 + 200 * 60_000) });
  assert.equal(p.pages.length, 4);
});

test("the safety categories of outbox mail are the moderator page and the admin safety alert", async () => {
  const { SAFETY_EMAIL_CATEGORIES, safetyEmailCategory } = await import("../src/lib/safety-email-categories.js");
  assert.deepEqual([...SAFETY_EMAIL_CATEGORIES], ["speech_buddy_safety", "safety_alert"]);
  assert.equal(safetyEmailCategory({ tag: "safety_alert" }), "safety_alert");
  assert.equal(safetyEmailCategory({ tag: "speech_buddy_safety" }), "speech_buddy_safety");
  assert.equal(safetyEmailCategory({ tag: null, dedupe_key: "speech-buddy-safety:moderator:abc" }), "speech_buddy_safety");
  assert.equal(safetyEmailCategory({ template_alias: "safety_alert", tag: null }), "safety_alert");
  for (const tag of ["password_reset", "ops_alert", "verify_email", null]) assert.equal(safetyEmailCategory({ tag }), null, String(tag));
});
