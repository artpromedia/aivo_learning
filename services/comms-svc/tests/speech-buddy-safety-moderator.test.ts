/**
 * SEC-3 (red team 2026-11-04): POST /api/comms/internal/speech-buddy-safety
 * used to fall back to safety@aivo.local when SAFETY_MODERATOR_EMAIL was
 * unset, so a hard flag was "sent" to an address that cannot receive mail
 * and the route answered ok. These tests pin the replacement behaviour:
 *
 *   - wrong / wrong-length / missing internal key: 401, nothing queued;
 *   - moderator configured: hard flags page the moderator (and the guardian);
 *   - no moderator outside development/test: nothing is ever addressed to a
 *     made-up recipient; the flag lands in the durable safety queue, the
 *     guardian is still emailed when there is one, and
 *     SAFETY_HARD_FLAG_FAIL_FATAL=1 answers 500;
 *   - a flag that reached neither the moderator nor the queue (the queue
 *     write failed) is answered 500, never "queued";
 *   - soft flags never page the moderator and never queue;
 *   - X14: when every send fails the flag is queued and answered 202, not
 *     200 "ok" (the DB-free cases are in speech-buddy-safety-delivery-truth);
 *   - X13: "the durable safety queue" is the safety_hard_flag_queue table
 *     (0411), read here from Postgres; nothing is written under
 *     SAFETY_QUEUE_DIR (pointed at an empty directory that must stay
 *     empty). A failed queue write is simulated with a store that throws.
 *
 * Synthetic data only (example.test recipients, random correlation ids).
 * Skipped without DATABASE_URL (the email outbox, audit rows and the queue
 * are relational).
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const INTERNAL_TOKEN = "sec3-safety-moderator-internal-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const GUARDIAN = `guardian-${RUN}@example.test`;
const MODERATOR = `moderator-${RUN}@example.test`;
const ROUTE = "/api/comms/internal/speech-buddy-safety";
const DEAD_ADDRESSES = ["safety@aivo.local", "safety@localhost"];

const ENV_KEYS = ["NODE_ENV", "SAFETY_MODERATOR_EMAIL", "SAFETY_QUEUE_DIR", "SAFETY_HARD_FLAG_FAIL_FATAL"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

let db: any;
let app: any;
let queueDir = "";
const correlationIds: string[] = [];

function setEnv(env: Partial<Record<(typeof ENV_KEYS)[number], string>>): void {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.SAFETY_QUEUE_DIR = queueDir;
  for (const [key, value] of Object.entries(env)) process.env[key] = value;
}

function flag(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const correlationId = `sec3-${RUN}-${crypto.randomBytes(4).toString("hex")}`;
  correlationIds.push(correlationId);
  return {
    learnerIdHash: crypto.createHash("sha256").update(`synthetic-${RUN}`).digest("hex"),
    category: "self_harm",
    severity: "hard",
    correlationId,
    ageBand: "8-10",
    raisedAt: "2026-11-14T00:00:00.000Z",
    ...overrides,
  };
}

async function post(payload: Record<string, unknown>, headers: Record<string, string> = { "x-internal-key": INTERNAL_TOKEN }) {
  return app.inject({ method: "POST", url: ROUTE, headers, payload });
}

/** Outbox recipients for one flag (its correlation id is in the body). */
async function outboxRecipients(correlationId: string): Promise<string[]> {
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(
    sql`SELECT to_email FROM email_outbox WHERE tag = 'speech_buddy_safety' AND text_body LIKE ${`%${correlationId}%`} ORDER BY to_email`,
  );
  return (r.rows ?? r).map((row: { to_email: string }) => row.to_email);
}

/** The SAFETY_ALERT_DISPATCHED audit details for one flag (null when no row was written). */
async function auditDetails(correlationId: string): Promise<Record<string, unknown> | null> {
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(
    sql`SELECT details FROM audit_events WHERE event_type = 'SAFETY_ALERT_DISPATCHED' AND resource_id = ${correlationId} ORDER BY seq DESC LIMIT 1`,
  );
  const row = (r.rows ?? r)[0] as { details?: Record<string, unknown> } | undefined;
  return row?.details ?? null;
}

async function queued(correlationId: string): Promise<Record<string, unknown> | null> {
  // X13: the pod file system is never the queue.
  assert.deepEqual(await readdir(queueDir), [], "nothing is written under SAFETY_QUEUE_DIR");
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(
    sql`SELECT correlation_id, category, severity, age_band, learner_id_hash, raised_at, reason, sent_at
          FROM safety_hard_flag_queue WHERE correlation_id = ${correlationId}`,
  );
  return ((r.rows ?? r)[0] as Record<string, unknown> | undefined) ?? null;
}

before(async () => {
  if (SKIP) return;
  queueDir = await mkdtemp(path.join(tmpdir(), "sec3-safety-queue-"));
  const { createDb } = await import("@aivo/db");
  db = createDb(url!);
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(db);
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
});

beforeEach(() => {
  if (!SKIP) setEnv({ NODE_ENV: "test" });
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
  if (SKIP) return;
  await app.close();
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  const { sql } = await import("drizzle-orm");
  for (const correlationId of correlationIds) {
    await db.execute(
      sql`DELETE FROM email_outbox WHERE tag = 'speech_buddy_safety' AND text_body LIKE ${`%${correlationId}%`}`,
    );
    await db.execute(sql`DELETE FROM safety_hard_flag_queue WHERE correlation_id = ${correlationId}`);
  }
  await (db as any).$client?.end?.();
  await rm(queueDir, { recursive: true, force: true });
});

test("the internal key is required: wrong, wrong-length and missing keys are refused and nothing is queued", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production" });
  const payload = flag({ to: GUARDIAN });
  for (const headers of [
    { "x-internal-key": `${INTERNAL_TOKEN.slice(0, -1)}X` }, // same length, wrong value
    { "x-internal-key": INTERNAL_TOKEN.slice(0, 8) }, // shorter
    { "x-internal-key": `${INTERNAL_TOKEN}-and-more` }, // longer
    { "x-internal-key": "aivo-internal-dev-key" }, // public dev fallback, refused in production
    {} as Record<string, string>,
  ]) {
    const res = await post(payload, headers);
    assert.equal(res.statusCode, 401, JSON.stringify(headers));
  }
  assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
  assert.equal(await queued(String(payload.correlationId)), null);
});

test("configured moderator: a hard flag pages the moderator and the guardian", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR });
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ok");
  assert.equal(res.json().moderator, undefined);
  assert.deepEqual(await outboxRecipients(String(payload.correlationId)), [GUARDIAN, MODERATOR].sort());
  assert.equal(await queued(String(payload.correlationId)), null);
});

test("configured moderator, no guardian: the moderator alone is paged", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR });
  const payload = flag({ category: "abuse_disclosure" });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(await outboxRecipients(String(payload.correlationId)), [MODERATOR]);
});

for (const NODE_ENV of ["production", "staging"]) {
  test(`${NODE_ENV}, no moderator, no guardian: the hard flag is queued, never sent to a made-up address`, { skip: SKIP }, async () => {
    setEnv({ NODE_ENV });
    const payload = flag();
    const res = await post(payload);
    assert.equal(res.statusCode, 202, res.body);
    assert.equal(res.json().status, "queued");
    assert.deepEqual(res.json().recipients, []);
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
    const entry = await queued(String(payload.correlationId));
    assert.ok(entry, "the flag is in the durable safety queue");
    assert.equal(entry.reason, "moderator_unconfigured");
    assert.equal(entry.sent_at, null, "unpaged until the resend job sends it");
    assert.equal(entry.category, "self_harm");
    // The queue entry carries the same minimised payload as before: no address.
    assert.doesNotMatch(JSON.stringify(entry), /@/);
  });
}

test("production, no moderator, guardian present: the guardian is emailed and the missing moderator page is tracked", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production" });
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ok");
  assert.equal(res.json().moderator, "unconfigured_queued");
  const recipients = await outboxRecipients(String(payload.correlationId));
  assert.deepEqual(recipients, [GUARDIAN]);
  for (const dead of DEAD_ADDRESSES) assert.ok(!recipients.includes(dead));
  const entry = await queued(String(payload.correlationId));
  assert.ok(entry, "the unpaged moderator alert is in the durable safety queue");
  assert.equal(entry.reason, "moderator_unconfigured");
  assert.equal(entry.sent_at, null);
});

test("production, no moderator, SAFETY_HARD_FLAG_FAIL_FATAL=1: the caller gets a 500, the flag is still queued", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production", SAFETY_HARD_FLAG_FAIL_FATAL: "1" });
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 500, res.body);
  assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
  assert.ok(await queued(String(payload.correlationId)));
});

// The queue write can fail (the queue table unreachable). A hard flag that
// reached neither the moderator nor the queue must not be acknowledged as
// "queued": the caller (ai-svc) keeps its own durable copy only when this
// route answers 5xx.
async function withUnwritableQueue(run: () => Promise<void>): Promise<void> {
  const { MemorySafetyQueueStore, setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  const failing = new MemorySafetyQueueStore();
  failing.failWrites = true;
  setSafetyQueueStore(failing);
  try {
    await run();
  } finally {
    setSafetyQueueStore(null);
  }
}

test("no moderator, no guardian, queue write fails: 500, never a false \"queued\"", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production" });
  await withUnwritableQueue(async () => {
    const payload = flag();
    const res = await post(payload);
    assert.equal(res.statusCode, 500, res.body);
    assert.notEqual(res.json().status, "queued");
    assert.equal(res.json().correlationId, payload.correlationId);
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
  });
});

test("no moderator, guardian present, queue write fails: the guardian is emailed and the caller gets a 500, never \"unconfigured_queued\"", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production" });
  await withUnwritableQueue(async () => {
    const payload = flag({ to: GUARDIAN });
    const res = await post(payload);
    assert.equal(res.statusCode, 500, res.body);
    assert.equal(res.json().moderator, "unconfigured_unqueued");
    assert.doesNotMatch(res.body, /unconfigured_queued/);
    // A human is still told: the guardian send is not withheld.
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), [GUARDIAN]);
  });
});

test("configured moderator: an unwritable queue is irrelevant, the page goes out", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR });
  await withUnwritableQueue(async () => {
    const payload = flag({ to: GUARDIAN });
    const res = await post(payload);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), [GUARDIAN, MODERATOR].sort());
  });
});

test("the audit row says whether the moderator was really paged", { skip: SKIP }, async () => {
  // Paged: configured moderator, send accepted.
  setEnv({ NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR });
  const paged = flag({ to: GUARDIAN });
  assert.equal((await post(paged)).statusCode, 200);
  const pagedAudit = await auditDetails(String(paged.correlationId));
  assert.equal(pagedAudit?.moderatorPaged, true);
  assert.equal(pagedAudit?.moderatorQueued, null);

  // Not paged, queued instead: no moderator configured, guardian emailed.
  setEnv({ NODE_ENV: "production" });
  const unpaged = flag({ to: GUARDIAN });
  assert.equal((await post(unpaged)).statusCode, 200);
  const unpagedAudit = await auditDetails(String(unpaged.correlationId));
  assert.equal(unpagedAudit?.moderatorPaged, false);
  assert.equal(unpagedAudit?.moderatorQueued, true);

  // A soft flag never pages the moderator: neither field applies.
  const soft = flag({ to: GUARDIAN, severity: "soft", category: "profanity" });
  assert.equal((await post(soft)).statusCode, 200);
  const softAudit = await auditDetails(String(soft.correlationId));
  assert.equal(softAudit?.moderatorPaged, null);
  assert.equal(softAudit?.moderatorQueued, null);
  // The audit row carries no address.
  assert.doesNotMatch(JSON.stringify([pagedAudit, unpagedAudit, softAudit]), /@/);
});

test("a moderator send that fails is not audited as a page", { skip: SKIP }, async () => {
  // Production refuses to send without the durable outbox, so with the
  // outbox switched off every send throws inside the route.
  setEnv({ NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR });
  const savedOutbox = process.env.EMAIL_OUTBOX_DISABLED;
  process.env.EMAIL_OUTBOX_DISABLED = "1";
  try {
    const payload = flag({ to: GUARDIAN });
    const res = await post(payload);
    const results = (res.json().results ?? []) as Array<{ status: string }>;
    assert.ok(results.length === 2 && results.every((r) => r.status === "failed"), res.body);
    // X14: a flag that reached no one is queued and answered 202, never 200 "ok".
    assert.equal(res.statusCode, 202, res.body);
    assert.equal(res.json().status, "queued");
    assert.ok(await queued(String(payload.correlationId)), "the undelivered flag is in the safety queue");
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
    const audit = await auditDetails(String(payload.correlationId));
    assert.equal(audit?.moderatorPaged, false, "the audit row must not claim a page that failed");
    assert.equal(audit?.moderatorQueued, true);
  } finally {
    if (savedOutbox === undefined) delete process.env.EMAIL_OUTBOX_DISABLED;
    else process.env.EMAIL_OUTBOX_DISABLED = savedOutbox;
  }
});

test("an unknown NODE_ENV is treated like production: no local default leaks out", { skip: SKIP }, async () => {
  for (const NODE_ENV of ["", "prod", "qa"]) {
    setEnv(NODE_ENV ? { NODE_ENV } : {});
    const payload = flag();
    const res = await post(payload);
    assert.equal(res.statusCode, 202, `${NODE_ENV}: ${res.body}`);
    assert.deepEqual(await outboxRecipients(String(payload.correlationId)), []);
    assert.ok(await queued(String(payload.correlationId)));
  }
});

test("development/test keep a clearly local moderator default", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "test" });
  const payload = flag();
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(await outboxRecipients(String(payload.correlationId)), ["safety@localhost"]);
  assert.equal(await queued(String(payload.correlationId)), null);
});

test("a soft flag never pages the moderator and is never queued", { skip: SKIP }, async () => {
  setEnv({ NODE_ENV: "production" });
  const withGuardian = flag({ to: GUARDIAN, severity: "soft", category: "profanity" });
  const sent = await post(withGuardian);
  assert.equal(sent.statusCode, 200, sent.body);
  assert.equal(sent.json().moderator, undefined);
  assert.deepEqual(await outboxRecipients(String(withGuardian.correlationId)), [GUARDIAN]);

  const noGuardian = flag({ severity: "soft", category: "profanity" });
  const logged = await post(noGuardian);
  assert.equal(logged.statusCode, 200, logged.body);
  assert.equal(logged.json().status, "logged_only");
  assert.deepEqual(await outboxRecipients(String(noGuardian.correlationId)), []);
  assert.equal(await queued(String(noGuardian.correlationId)), null);
});

test("the route source has no hard-coded fallback recipient", async () => {
  const src = await readFile(new URL("../src/routes/notifications.ts", import.meta.url), "utf8");
  // No string literal of the old address (a comment may still name it).
  assert.doesNotMatch(src, /["'`]safety@aivo\.local["'`]/);
  assert.doesNotMatch(src, /SAFETY_MODERATOR_EMAIL\s*\|\|/);
  assert.match(src, /const moderatorAddr = safetyModeratorEmail\(\);/);
});
