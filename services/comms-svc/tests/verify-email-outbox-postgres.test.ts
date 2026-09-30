/**
 * Verification-email outbox against real Postgres: the worker is the only
 * writer of `sent`, and only with a provider message id (issue #43).
 *
 *   - two concurrent drains never deliver the same canonical row twice;
 *   - a provider that answers without accepting (queued / no id) or refuses
 *     leaves the row retryable, never `sent`;
 *   - bounce/complaint webhooks reconcile the delivered row by provider id,
 *     idempotently;
 *   - superseded rows are never reserved.
 *
 * Rows are dated far in the past so each drain (ORDER BY next_retry_at) picks
 * this file's rows first. Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;

type SendRaw = NonNullable<import("../src/lib/email-worker.js").DeliverSenders["sendRaw"]>;

async function setup() {
  const { createDb } = await import("@aivo/db");
  return createDb(url!);
}

async function seedCanonical(db: any, n: number, extra: Record<string, unknown> = {}) {
  const { enqueueEmail } = await import("../src/lib/email-outbox.js");
  const { sql } = await import("drizzle-orm");
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const userId = crypto.randomUUID();
    const dedupeKey = `verify-email|${userId}|${crypto.randomBytes(8).toString("hex")}`;
    const { id } = await enqueueEmail(db, {
      kind: "template",
      to: `verify-${userId.slice(0, 8)}@example.test`,
      templateAlias: "verify_email",
      templateModel: { verifyUrl: `https://app.test/verify-email?token=${crypto.randomBytes(8).toString("hex")}`, name: "P" },
      tag: "verify_email",
      dedupeKey,
      ...extra,
    });
    ids.push(id);
  }
  await db.execute(sql`
    UPDATE email_outbox SET next_retry_at = '2000-01-01T00:00:00Z'
    WHERE id = ANY(${`{${ids.join(",")}}`}::uuid[])
  `);
  return ids;
}

async function rowsById(db: any, ids: string[]) {
  const { emailOutbox } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(inArray(emailOutbox.id, ids));
}

async function cleanup(db: any, ids: string[]) {
  const { emailOutbox } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  if (ids.length) await db.delete(emailOutbox).where(inArray(emailOutbox.id, ids));
}

test("two concurrent drains deliver each canonical row exactly once, with its provider id", { skip: SKIP }, async () => {
  const db = await setup();
  const { runEmailOutboxDrainOnce } = await import("../src/lib/email-worker.js");
  const ids = await seedCanonical(db, 4);
  const delivered: string[] = [];
  const sendRaw: SendRaw = async (opts) => {
    delivered.push(opts.to);
    await new Promise((r) => setTimeout(r, 50));
    return { status: "sent", messageId: `pm-${crypto.randomUUID()}` };
  };
  try {
    const [a, b] = await Promise.all([
      runEmailOutboxDrainOnce(db, { batchSize: 2, senders: { sendRaw } }),
      runEmailOutboxDrainOnce(db, { batchSize: 2, senders: { sendRaw } }),
    ]);
    assert.equal(a.sent + b.sent, 4);
    assert.equal(new Set(delivered).size, delivered.length, "no recipient delivered twice");
    const rows = await rowsById(db, ids);
    for (const r of rows) {
      assert.equal(r.status, "sent");
      assert.match(String(r.providerMessageId), /^pm-/);
      assert.ok(r.sentAt);
    }
  } finally {
    await cleanup(db, ids);
  }
});

test("a provider answer without acceptance never marks the row sent", { skip: SKIP }, async () => {
  const db = await setup();
  const { runEmailOutboxDrainOnce } = await import("../src/lib/email-worker.js");
  const answers: Array<Awaited<ReturnType<SendRaw>>> = [
    { status: "queued", messageId: "outbox-row-id" },
    { status: "sent", messageId: "" },
    { status: "failed", messageId: "" },
  ];
  const ids = await seedCanonical(db, answers.length);
  let i = 0;
  const sendRaw: SendRaw = async () => answers[i++]!;
  try {
    const out = await runEmailOutboxDrainOnce(db, { batchSize: answers.length, senders: { sendRaw } });
    assert.equal(out.sent, 0);
    assert.equal(out.failed, answers.length);
    for (const r of await rowsById(db, ids)) {
      assert.equal(r.status, "failed", "retryable, not delivered");
      assert.equal(r.providerMessageId, null);
      assert.equal(r.sentAt, null);
      assert.match(String(r.lastError), /did not accept/);
    }
  } finally {
    await cleanup(db, ids);
  }
});

test("a permanent provider refusal dead-letters without a provider id", { skip: SKIP }, async () => {
  const db = await setup();
  const { runEmailOutboxDrainOnce } = await import("../src/lib/email-worker.js");
  const ids = await seedCanonical(db, 1);
  const sendRaw: SendRaw = async () => {
    throw Object.assign(new Error("Postmark 406 inactive recipient"), { code: 406 });
  };
  try {
    const out = await runEmailOutboxDrainOnce(db, { batchSize: 1, senders: { sendRaw } });
    assert.equal(out.deadLettered, 1);
    const [r] = await rowsById(db, ids);
    assert.equal(r.status, "dead_letter");
    assert.equal(r.providerMessageId, null);
  } finally {
    await cleanup(db, ids);
  }
});

test("bounce webhook reconciles the delivered row by provider id, idempotently", { skip: SKIP }, async () => {
  const db = await setup();
  const { runEmailOutboxDrainOnce } = await import("../src/lib/email-worker.js");
  const { recordProviderEvent } = await import("../src/lib/email-outbox.js");
  const ids = await seedCanonical(db, 1);
  const messageId = `pm-${crypto.randomUUID()}`;
  const sendRaw: SendRaw = async () => ({ status: "sent", messageId });
  try {
    await runEmailOutboxDrainOnce(db, { batchSize: 1, senders: { sendRaw } });
    assert.equal(await recordProviderEvent(db, { type: "bounced", messageId }), 1);
    assert.equal(await recordProviderEvent(db, { type: "bounced", messageId }), 0, "replayed webhook is a no-op");
    assert.equal(await recordProviderEvent(db, { type: "delivered", messageId }), 0);
    const [r] = await rowsById(db, ids);
    assert.equal(r.status, "bounced");
    assert.equal(r.providerMessageId, messageId);
  } finally {
    await cleanup(db, ids);
  }
});

test("superseded rows are never reserved for delivery", { skip: SKIP }, async () => {
  const db = await setup();
  const { reservePendingBatch } = await import("../src/lib/email-outbox.js");
  const { emailOutbox } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const ids = await seedCanonical(db, 2);
  try {
    await db.update(emailOutbox).set({ status: "superseded" } as any).where(inArray(emailOutbox.id, ids));
    // Reserve inside a rolled-back transaction so other suites' rows are untouched.
    const ROLLBACK = new Error("rollback");
    let batch: Array<{ id: string }> = [];
    await db
      .transaction(async (tx: any) => {
        batch = await reservePendingBatch(tx, 500);
        throw ROLLBACK;
      })
      .catch((err: unknown) => {
        if (err !== ROLLBACK) throw err;
      });
    assert.ok(batch.every((r) => !ids.includes(r.id)));
  } finally {
    await cleanup(db, ids);
  }
});
