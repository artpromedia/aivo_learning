/**
 * X13 on real Postgres: the safety_hard_flag_queue table (0411) and its
 * reader survive a pod restart.
 *
 * Every case talks to the database through its own connection and closes
 * it before the "restarted" one opens, so nothing in process memory carries
 * a flag from one "pod" to the next:
 *
 *   - a flag the route could not deliver (every send failed) is a row, and a
 *     fresh connection's resend run pages the moderator through the durable
 *     email outbox and marks it sent;
 *   - a row claimed by a replica that died after writing the moderator's
 *     outbox row but before marking it sent is re-sent when its lease runs
 *     out, and the outbox's dedupe key keeps that to one moderator email;
 *   - a retried flag (same correlation id) is one row, not two;
 *   - the ops alert reads the table and records when it paged;
 *   - X13 retention (owner accepted the recommended default on 2026-11-15):
 *     a row sent more than 1 year before the job's clock is deleted; a row
 *     sent exactly 1 year before, a newer one and an unsent one are kept;
 *   - the down migration refuses while an unsent row exists.
 *
 * Skipped without DATABASE_URL (a packages/db-migrated database, as the
 * other comms-svc DB suites). Synthetic data only; every row it writes is
 * deleted afterwards.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const INTERNAL_TOKEN = "x13-pg-internal-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
const RUN = crypto.randomBytes(4).toString("hex");
const MODERATOR = `oncall-${RUN}@aivo-safety-oncall.org`;
const ENV = { NODE_ENV: "production", SAFETY_MODERATOR_EMAIL: MODERATOR };
const correlationIds: string[] = [];

function cid(): string {
  const id = `x13pg-${RUN}-${crypto.randomBytes(4).toString("hex")}`;
  correlationIds.push(id);
  return id;
}

/** One "pod": its own connection, closed by the caller. */
async function pod() {
  const { createDb } = await import("@aivo/db");
  const db: any = createDb(url!);
  return { db, close: async () => db.$client?.end?.() };
}

async function rows(db: any, q: any): Promise<any[]> {
  const r = await db.execute(q);
  return Array.isArray(r) ? r : (r.rows ?? []);
}

async function queueRow(db: any, correlationId: string) {
  const { sql } = await import("drizzle-orm");
  return (await rows(db, sql`SELECT * FROM safety_hard_flag_queue WHERE correlation_id = ${correlationId}`))[0];
}

async function moderatorOutbox(db: any, correlationId: string) {
  const { sql } = await import("drizzle-orm");
  return rows(
    db,
    sql`SELECT to_email, dedupe_key FROM email_outbox WHERE tag = 'speech_buddy_safety' AND to_email = ${MODERATOR} AND text_body LIKE ${`%${correlationId}%`}`,
  );
}

after(async () => {
  if (SKIP) return;
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  for (const id of correlationIds) {
    await db.execute(sql`DELETE FROM safety_hard_flag_queue WHERE correlation_id = ${id}`);
    await db.execute(sql`DELETE FROM email_outbox WHERE tag = 'speech_buddy_safety' AND text_body LIKE ${`%${id}%`}`);
  }
  await close();
});

test("a flag the route could not deliver is a row; a restarted pod's resend run pages the moderator and marks it sent", { skip: SKIP }, async () => {
  const id = cid();
  // Pod 1: every send fails (the outbox insert throws), so the route queues.
  {
    const { db, close } = await pod();
    const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
    const failingOutbox = {
      execute: async () => {
        throw new Error("synthetic outbox failure");
      },
    };
    setEmailOutboxDb(failingOutbox);
    const saved = { NODE_ENV: process.env.NODE_ENV, SAFETY_MODERATOR_EMAIL: process.env.SAFETY_MODERATOR_EMAIL };
    Object.assign(process.env, ENV);
    const Fastify = (await import("fastify")).default;
    const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
    const app = Fastify({ logger: false });
    registerNotificationRoutes(app, db);
    await app.ready();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/comms/internal/speech-buddy-safety",
        headers: { "x-internal-key": INTERNAL_TOKEN },
        payload: { learnerIdHash: "b".repeat(64), category: "self_harm", severity: "hard", correlationId: id, ageBand: "8-10" },
      });
      assert.equal(res.statusCode, 202, res.body);
      assert.equal(res.json().status, "queued");
    } finally {
      await app.close();
      setEmailOutboxDb(null);
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await close();
    }
  }
  // Pod 2: a fresh connection; the queue is the only memory.
  const { db, close } = await pod();
  try {
    const row = await queueRow(db, id);
    assert.ok(row, "the flag survived the restart");
    assert.equal(row.reason, "send_failed");
    assert.equal(row.sent_at, null);
    assert.doesNotMatch(JSON.stringify(row), /@/, "no address in the queue");

    const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
    setEmailOutboxDb(db);
    const saved = process.env.NODE_ENV;
    process.env.NODE_ENV = "production"; // the durable outbox is required
    const { runSafetyQueueResendOnce, moderatorPageDedupeKey } = await import("../src/lib/safety-hard-flag.js");
    try {
      const outcome = await runSafetyQueueResendOnce(db, { env: ENV });
      assert.ok((outcome.sent ?? 0) >= 1, JSON.stringify(outcome));
    } finally {
      setEmailOutboxDb(null);
      if (saved === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = saved;
    }
    const sent = await queueRow(db, id);
    assert.ok(sent.sent_at, "marked sent");
    assert.ok(sent.sent_message_id, "with the outbox row id");
    const outbox = await moderatorOutbox(db, id);
    assert.deepEqual(outbox.map((r) => r.dedupe_key), [moderatorPageDedupeKey(id)]);
  } finally {
    await close();
  }
});

test("restart mid-send: a claimed row whose outbox write landed but whose mark did not is re-sent once, without a second email", { skip: SKIP }, async () => {
  const id = cid();
  const { createPgSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  const { moderatorPageDedupeKey, runSafetyQueueResendOnce, speechBuddySafetyMessage } = await import("../src/lib/safety-hard-flag.js");
  const { setEmailOutboxDb, sendEmail } = await import("../src/lib/postmark.js");
  const { sql } = await import("drizzle-orm");
  // Pod 1 queues, claims under a lease, writes the moderator's outbox row and dies.
  {
    const { db, close } = await pod();
    const store = createPgSafetyQueueStore(db);
    await store.enqueue({ correlationId: id, category: "abuse_disclosure", severity: "hard", ageBand: null, learnerIdHash: null, raisedAt: null, reason: "send_failed" });
    const claimed = (await store.claimDue(500, 60_000)).filter((f) => f.correlationId === id);
    assert.equal(claimed.length, 1);
    // Inside the lease nobody else can claim it.
    assert.equal((await store.claimDue(500, 60_000)).filter((f) => f.correlationId === id).length, 0);
    const m = speechBuddySafetyMessage(claimed[0]!);
    setEmailOutboxDb(db);
    await sendEmail({ to: MODERATOR, subject: m.subject, htmlBody: m.html, textBody: m.text, tag: "speech_buddy_safety", dedupeKey: moderatorPageDedupeKey(id) });
    setEmailOutboxDb(null);
    await close(); // never marked sent
  }
  // Pod 2, after the lease ran out.
  const { db, close } = await pod();
  try {
    await db.execute(sql`UPDATE safety_hard_flag_queue SET next_attempt_at = now() - interval '1 second' WHERE correlation_id = ${id}`);
    assert.equal((await queueRow(db, id)).sent_at, null);
    setEmailOutboxDb(db);
    const saved = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await runSafetyQueueResendOnce(db, { env: ENV });
    } finally {
      setEmailOutboxDb(null);
      if (saved === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = saved;
    }
    const row = await queueRow(db, id);
    assert.ok(row.sent_at, "re-sent after the restart");
    assert.equal(row.attempts, 2);
    assert.equal((await moderatorOutbox(db, id)).length, 1, "one moderator email, not two");
  } finally {
    await close();
  }
});

test("a retried flag is one row, and the ops alert reads and stamps the table", { skip: SKIP }, async () => {
  const id = cid();
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  try {
    const { createPgSafetyQueueStore } = await import("../src/lib/safety-queue.js");
    const store = createPgSafetyQueueStore(db);
    const e = { correlationId: id, category: "self_harm", severity: "hard", ageBand: "8-10", learnerIdHash: "c".repeat(64), raisedAt: null, reason: "moderator_unconfigured" as const };
    assert.equal((await store.enqueue(e)).duplicate, false);
    assert.deepEqual(await store.enqueue({ ...e, reason: "send_failed" }), { id: null, duplicate: true });
    assert.equal((await rows(db, sql`SELECT 1 FROM safety_hard_flag_queue WHERE correlation_id = ${id}`)).length, 1);
    assert.equal((await queueRow(db, id)).reason, "moderator_unconfigured", "the first row is kept");

    await db.execute(sql`UPDATE safety_hard_flag_queue SET queued_at = now() - interval '20 minutes' WHERE correlation_id = ${id}`);
    const pages: any[] = [];
    const { runSafetyQueueResendOnce, resetSafetyQueueResendStateForTest } = await import("../src/lib/safety-hard-flag.js");
    resetSafetyQueueResendStateForTest();
    await runSafetyQueueResendOnce(db, { env: { NODE_ENV: "production" }, page: async (p) => pages.push(p) });
    const queueId = (await queueRow(db, id)).id;
    assert.ok(pages.some((p) => p.severity === "critical" && p.context.queueIds.includes(queueId)), JSON.stringify(pages));
    assert.ok((await queueRow(db, id)).ops_alerted_at, "the page is recorded");
  } finally {
    await close();
  }
});

test("a dead-lettered moderator page is read from the email outbox and paged; a retried one is not", { skip: SKIP }, async () => {
  const id = cid();
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  const { moderatorPageDedupeKey, runSafetyQueueResendOnce, resetSafetyQueueResendStateForTest } = await import("../src/lib/safety-hard-flag.js");
  try {
    const [row] = await rows(
      db,
      sql`INSERT INTO email_outbox (dedupe_key, send_kind, to_email, subject, text_body, tag, status)
          VALUES (${moderatorPageDedupeKey(id)}, 'raw', ${MODERATOR}, 'x13', ${`Correlation id: ${id}`}, 'speech_buddy_safety', 'dead_letter')
          RETURNING id`,
    );
    resetSafetyQueueResendStateForTest();
    const pages: any[] = [];
    await runSafetyQueueResendOnce(db, { env: { NODE_ENV: "production" }, page: async (p) => pages.push(p) });
    const dead = pages.find((p) => /dead-lettered/.test(p.title));
    assert.ok(dead && dead.context.outboxIds.includes(String(row.id)), JSON.stringify(pages));

    // An operator retry supersedes the row: it is no longer paged.
    await db.execute(sql`UPDATE email_outbox SET status = 'superseded' WHERE id = ${row.id}::uuid`);
    resetSafetyQueueResendStateForTest();
    const after: any[] = [];
    await runSafetyQueueResendOnce(db, { env: { NODE_ENV: "production" }, page: async (p) => after.push(p) });
    assert.ok(!after.some((p) => /dead-lettered/.test(p.title) && p.context.outboxIds.includes(String(row.id))), JSON.stringify(after));
  } finally {
    await close();
  }
});

test("a dead-lettered admin safety alert email is read from the outbox and paged; ordinary dead mail is not (P1 review)", { skip: SKIP }, async () => {
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  const { runSafetyQueueResendOnce, resetSafetyQueueResendStateForTest } = await import("../src/lib/safety-hard-flag.js");
  try {
    const [alertRow] = await rows(
      db,
      sql`INSERT INTO email_outbox (send_kind, to_email, subject, text_body, tag, status)
          VALUES ('raw', ${MODERATOR}, 'p1-safety-alert', 'flag', 'safety_alert', 'dead_letter')
          RETURNING id`,
    );
    const [plainRow] = await rows(
      db,
      sql`INSERT INTO email_outbox (send_kind, to_email, subject, text_body, tag, status)
          VALUES ('raw', ${MODERATOR}, 'p1-reset', 'reset', 'password_reset', 'dead_letter')
          RETURNING id`,
    );
    resetSafetyQueueResendStateForTest();
    const pages: any[] = [];
    await runSafetyQueueResendOnce(db, { env: { NODE_ENV: "production" }, page: async (p) => pages.push(p) });
    const dead = pages.find((p) => p.context?.category === "safety_alert");
    assert.ok(dead && dead.severity === "critical" && dead.context.outboxIds.includes(String(alertRow.id)), JSON.stringify(pages));
    assert.ok(!pages.some((p) => JSON.stringify(p.context ?? {}).includes(String(plainRow.id))), "ordinary dead mail is not a safety alert");
    await db.execute(sql`DELETE FROM email_outbox WHERE id IN (${alertRow.id}::uuid, ${plainRow.id}::uuid)`);
  } finally {
    await close();
  }
});

test("X13 retention: a row sent more than 1 year ago is deleted; a newer sent row and an old unsent row are kept", { skip: SKIP }, async () => {
  // Owner accepted the recommended default on 2026-11-15 (keep sent rows 1
  // year). The clock is controlled: the job is given `now`, and each row's
  // sent_at is set relative to it, one second either side of the cutoff.
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  try {
    const { createPgSafetyQueueStore } = await import("../src/lib/safety-queue.js");
    const store = createPgSafetyQueueStore(db);
    const { runSafetyQueueRetention, sentRowCutoff } = await import("../src/lib/safety-queue-retention.js");
    const now = new Date("2026-11-15T12:00:00.000Z");
    const cutoff = sentRowCutoff(now);
    assert.equal(cutoff.toISOString(), "2025-11-15T12:00:00.000Z");
    const ids = { expired: cid(), boundary: cid(), recent: cid(), unsent: cid() };
    for (const correlationId of Object.values(ids)) {
      await store.enqueue({ correlationId, category: "self_harm", severity: "hard", ageBand: "8-10", learnerIdHash: "d".repeat(64), raisedAt: null, reason: "send_failed" });
    }
    const at = (ms: number) => new Date(cutoff.getTime() + ms).toISOString();
    const setSent = async (correlationId: string, sentAt: string) =>
      db.execute(sql`UPDATE safety_hard_flag_queue SET queued_at = ${sentAt}::timestamptz, sent_at = ${sentAt}::timestamptz WHERE correlation_id = ${correlationId}`);
    await setSent(ids.expired, at(-1000));
    await setSent(ids.boundary, at(0));
    await setSent(ids.recent, at(30 * 86_400_000));
    // Unsent and queued two years before `now`: never deleted by retention.
    await db.execute(sql`UPDATE safety_hard_flag_queue SET queued_at = ${at(-365 * 86_400_000)}::timestamptz WHERE correlation_id = ${ids.unsent}`);

    const r = await runSafetyQueueRetention(db, now);
    assert.ok(r.deleted >= 1);
    assert.equal(await queueRow(db, ids.expired), undefined, "sent more than 1 year ago: deleted");
    assert.ok(await queueRow(db, ids.boundary), "sent exactly 1 year ago: kept");
    assert.ok(await queueRow(db, ids.recent), "sent within the year: kept");
    const unsent = await queueRow(db, ids.unsent);
    assert.ok(unsent && unsent.sent_at === null, "an unsent flag is never deleted, however old");

    // A second run deletes nothing more of these rows.
    await runSafetyQueueRetention(db, now);
    assert.ok(await queueRow(db, ids.boundary));
    assert.ok(await queueRow(db, ids.unsent));
  } finally {
    await close();
  }
});

test("the 0411 down migration refuses while an unsent hard flag is queued", { skip: SKIP }, async () => {
  const id = cid();
  const { db, close } = await pod();
  const { sql } = await import("drizzle-orm");
  try {
    await db.execute(sql`INSERT INTO safety_hard_flag_queue (correlation_id, category, reason) VALUES (${id}, 'self_harm', 'send_failed')`);
    const down = await readFile(new URL("../../../packages/db/drizzle/down/0411_safety_hard_flag_queue.down.sql", import.meta.url), "utf8");
    // The guard is the file's first statement; the DROPs after it never run.
    const guard = down.match(/DO \$\$[\s\S]*?\$\$;/)?.[0];
    assert.ok(guard, "the down file opens with its refusal guard");
    assert.ok(down.indexOf(guard) < down.indexOf("DROP TABLE"), "the guard runs before the DROP");
    await assert.rejects(
      db.transaction(async (tx: any) => tx.execute(sql.raw(guard))),
      /unsent hard flag/,
    );
    assert.ok(await queueRow(db, id), "nothing was dropped");
  } finally {
    await close();
  }
});
