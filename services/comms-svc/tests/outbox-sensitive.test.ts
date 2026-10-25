/**
 * G-060: email_outbox must not keep MFA codes, temporary passwords or token
 * links once a row is delivered, and old rows are purged.
 *
 *   - an mfa_code send keeps its model while pending (the worker still renders
 *     the code), and after markSent no part of the row holds the code;
 *   - a staff_credentials raw row loses its temporary password on send;
 *   - the retention sweep nulls bodies of rows sent > 7 days ago, deletes
 *     terminal rows > 90 days old, scrubs sensitive rows other services wrote
 *     as already sent, and never touches pending or failed rows.
 *
 * The sweep runs inside a transaction that is rolled back, so it cannot alter
 * rows owned by test files running concurrently on the same database. No
 * drain is run for the same reason (a drain reserves the oldest due rows,
 * whoever owns them). Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = "b04-outbox-sensitive-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const INTERNAL = { "x-internal-key": "b04-outbox-sensitive-internal-token" };

let db: any;
let app: any;

function addr(label: string) {
  return `sensitive-${label}-${RUN}@example.test`;
}

async function rowsFor(to: string) {
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, to));
}

before(async () => {
  if (SKIP) return;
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

after(async () => {
  if (SKIP) return;
  await app.close();
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM email_outbox WHERE to_email LIKE ${`sensitive-%-${RUN}@example.test`}`);
});

async function park(to: string) {
  // Keep this file's pending rows out of any concurrently running drain.
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`UPDATE email_outbox SET next_retry_at = '2999-01-01T00:00:00Z' WHERE to_email = ${to} AND status = 'pending'`);
}

test("mfa_code: pending row still delivers the code; after send the row holds no code", { skip: SKIP }, async () => {
  const to = addr("mfa");
  const code = String(crypto.randomInt(100000, 999999));
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/mfa-code",
    headers: INTERNAL,
    payload: { to, code, name: "Pat" },
  });
  assert.equal(res.statusCode, 200, res.body);
  await park(to);

  const [pending] = await rowsFor(to);
  assert.equal(pending.status, "pending");
  assert.equal((pending.templateModel as any)?.code, code, "worker input kept until send");

  // The worker renders a pending row exactly as reserved; the code is there.
  const { deliverOne } = await import("../src/lib/email-worker.js");
  let delivered = "";
  await deliverOne(
    {
      id: pending.id,
      send_kind: pending.sendKind,
      to_email: pending.toEmail,
      subject: pending.subject,
      html_body: pending.htmlBody,
      text_body: pending.textBody,
      template_alias: pending.templateAlias,
      template_model: pending.templateModel,
      tag: pending.tag,
      reply_to: pending.replyTo,
      metadata: pending.metadata,
      attempt: pending.attempt,
      max_attempts: pending.maxAttempts,
    },
    {
      sendRaw: async (o) => {
        delivered = `${o.subject}\n${o.textBody}\n${o.htmlBody}`;
        return { status: "sent", messageId: `pm-${RUN}` };
      },
    },
  );
  assert.ok(delivered.includes(code), "delivered message carries the code");

  const { markSent, REDACTED_EMAIL_BODY } = await import("../src/lib/email-outbox.js");
  await markSent(db, pending.id, `pm-${RUN}`);
  const [sent] = await rowsFor(to);
  assert.equal(sent.status, "sent");
  assert.equal(sent.providerMessageId, `pm-${RUN}`);
  assert.equal(sent.templateModel, null);
  assert.equal(sent.textBody, REDACTED_EMAIL_BODY);
  assert.equal(sent.htmlBody, REDACTED_EMAIL_BODY);
  assert.ok(!JSON.stringify(sent).includes(code), "no part of the row holds the code");
  assert.equal(sent.toEmail, to, "envelope kept for bounce reconciliation");
});

test("staff_credentials: the temporary password does not survive send", { skip: SKIP }, async () => {
  const to = addr("staff");
  const tempPassword = `Tmp-${crypto.randomBytes(6).toString("hex")}`;
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/staff-credentials",
    headers: INTERNAL,
    payload: { to, name: "Lee", roleLabel: "teacher", schoolName: "Lincoln", tempPassword, loginUrl: "https://app.test/login" },
  });
  assert.ok(res.statusCode < 300, res.body);
  await park(to);
  const [pending] = await rowsFor(to);
  assert.ok(String(pending.textBody).includes(tempPassword) || String(pending.htmlBody).includes(tempPassword));

  const { markSent } = await import("../src/lib/email-outbox.js");
  await markSent(db, pending.id, `pm-staff-${RUN}`);
  const [sent] = await rowsFor(to);
  assert.ok(!JSON.stringify(sent).includes(tempPassword));
});

test("a non-sensitive row keeps its body on send", { skip: SKIP }, async () => {
  const { enqueueEmail, markSent } = await import("../src/lib/email-outbox.js");
  const to = addr("plain");
  const { id } = await enqueueEmail(db, { kind: "raw", to, subject: "Weekly progress", textBody: "Great week", tag: "progress_report" });
  await park(to);
  await markSent(db, id, `pm-plain-${RUN}`);
  const [row] = await rowsFor(to);
  assert.equal(row.textBody, "Great week");
  assert.equal(row.subject, "Weekly progress");
});

class Rollback extends Error {}

test("retention sweep: 7-day body purge, 90-day delete, sensitive scrub, pending untouched", { skip: SKIP }, async () => {
  const { sql } = await import("drizzle-orm");
  const { runEmailOutboxRetention } = await import("../src/lib/email-outbox-retention.js");
  const { REDACTED_EMAIL_BODY } = await import("../src/lib/email-outbox.js");
  const day = 86_400_000;
  const now = new Date();
  const ago = (d: number) => new Date(now.getTime() - d * day).toISOString();

  const seed = [
    { label: "sent-8d", status: "sent", created: ago(8), sent: ago(8), tag: "progress_report", model: null },
    { label: "sent-3d", status: "sent", created: ago(3), sent: ago(3), tag: "progress_report", model: null },
    { label: "sent-91d", status: "sent", created: ago(91), sent: ago(91), tag: "progress_report", model: null },
    { label: "dead-91d", status: "dead_letter", created: ago(91), sent: null, tag: "progress_report", model: null },
    { label: "pending-91d", status: "pending", created: ago(91), sent: null, tag: "progress_report", model: null },
    { label: "failed-91d", status: "failed", created: ago(91), sent: null, tag: "progress_report", model: null },
    { label: "pending-mfa", status: "pending", created: ago(0), sent: null, tag: "mfa_code", model: { code: "424242" } },
    { label: "invite-sent-by-other-svc", status: "sent", created: ago(0), sent: ago(0), tag: "collaboration_invite", model: { acceptUrl: "https://app.test/accept?token=secret-token" } },
    { label: "dead-mfa", status: "dead_letter", created: ago(0), sent: null, tag: "mfa_code", model: { code: "737373" } },
  ];

  let outcome: any;
  const after: Record<string, any> = {};
  try {
    await db.transaction(async (tx: any) => {
      for (const s of seed) {
        const isTemplate = s.model !== null;
        await tx.execute(sql`
          INSERT INTO email_outbox (send_kind, to_email, subject, html_body, text_body, template_alias, template_model,
                                    tag, status, next_retry_at, created_at, updated_at, sent_at)
          VALUES (${isTemplate ? "template" : "raw"}, ${addr(s.label)}, ${isTemplate ? null : "Subject"},
                  ${isTemplate ? null : "<p>body</p>"}, ${isTemplate ? null : "body"},
                  ${isTemplate ? s.tag : null}, ${isTemplate ? JSON.stringify(s.model) : null}::jsonb,
                  ${s.tag}, ${s.status}, '2999-01-01T00:00:00Z', ${s.created}::timestamptz, ${s.created}::timestamptz,
                  ${s.sent}::timestamptz)
        `);
      }
      outcome = await runEmailOutboxRetention(tx, now);
      for (const s of seed) {
        const r = (await tx.execute(sql`SELECT * FROM email_outbox WHERE to_email = ${addr(s.label)}`)) as any;
        const rows = Array.isArray(r) ? r : r.rows;
        after[s.label] = rows[0] ?? null;
      }
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }

  assert.equal(after["sent-8d"].html_body, null);
  assert.equal(after["sent-8d"].text_body, null);
  assert.equal(after["sent-8d"].subject, "Subject", "envelope kept");
  assert.equal(after["sent-3d"].text_body, "body", "recent sent rows keep their body");
  assert.equal(after["sent-91d"], null, "old sent row deleted");
  assert.equal(after["dead-91d"], null, "old dead-letter row deleted");
  assert.equal(after["pending-91d"].text_body, "body", "pending rows are never touched");
  assert.equal(after["pending-91d"].status, "pending");
  assert.equal(after["failed-91d"].text_body, "body", "retryable rows are never touched");
  assert.equal(after["pending-mfa"].template_model.code, "424242", "a pending sensitive row keeps what the worker needs");
  assert.equal(after["invite-sent-by-other-svc"].template_model, null);
  assert.equal(after["invite-sent-by-other-svc"].text_body, REDACTED_EMAIL_BODY);
  assert.equal(after["dead-mfa"].template_model, null);
  assert.ok(outcome.deleted >= 2 && outcome.bodiesCleared >= 1 && outcome.scrubbed >= 2, JSON.stringify(outcome));
});
