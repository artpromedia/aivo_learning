/**
 * G-003 / G-089: /api/comms/send and /api/comms/email are no longer a mail
 * relay for any authenticated user, and help-center acknowledgements go
 * through the dedicated internal support-ack route.
 *
 *   - learner, parent and teacher JWTs get 403 on both routes, and nothing
 *     reaches the outbox (the outbox worker is the only path to a provider);
 *   - the internal key gets 202; PLATFORM_ADMIN gets 202 for a template and
 *     400 for raw htmlBody;
 *   - support-ack queues once per request id and refuses callers without the
 *     internal key.
 *
 * Runs against real Postgres (outbox rows, rate_limits); skipped without
 * DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = "b04-send-lockdown-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");

let db: any;
let app: any;

function addr(label: string) {
  return `lockdown-${label}-${RUN}@example.test`;
}

async function outboxRowsFor(to: string) {
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, to));
}

async function tokenFor(role: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: crypto.randomUUID(), role, tenantId: crypto.randomUUID() }, "5m");
}

const INTERNAL = { "x-internal-key": "b04-send-lockdown-internal-token" };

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
  await db.execute(sql`DELETE FROM email_outbox WHERE to_email LIKE ${`lockdown-%-${RUN}@example.test`}`);
  await db.execute(sql`DELETE FROM email_outbox WHERE dedupe_key LIKE ${`support-ack-B04-${RUN}%`}`);
});

for (const role of ["LEARNER", "PARENT", "TEACHER"]) {
  test(`${role} JWT gets 403 on /api/comms/send and /api/comms/email, and nothing is queued`, { skip: SKIP }, async () => {
    const token = await tokenFor(role);
    const to = addr(role.toLowerCase());
    const send = await app.inject({
      method: "POST",
      url: "/api/comms/send",
      headers: { authorization: `Bearer ${token}` },
      payload: { channel: "email", recipient: to, template: "welcome", data: { name: "x" } },
    });
    assert.equal(send.statusCode, 403, send.body);
    assert.deepEqual(send.json(), { error: "forbidden" });

    const email = await app.inject({
      method: "POST",
      url: "/api/comms/email",
      headers: { authorization: `Bearer ${token}` },
      payload: { to, subject: "Reset your password", htmlBody: "<a href='https://evil.test'>reset</a>" },
    });
    assert.equal(email.statusCode, 403, email.body);
    assert.deepEqual(email.json(), { error: "forbidden" });

    assert.equal((await outboxRowsFor(to)).length, 0);
  });
}

test("no credentials, a bad token, or a malformed body all get 403 before validation", { skip: SKIP }, async () => {
  for (const headers of [{}, { authorization: "Bearer not-a-jwt" }, { "x-internal-key": "wrong" }]) {
    for (const path of ["/api/comms/send", "/api/comms/email"]) {
      const res = await app.inject({ method: "POST", url: path, headers, payload: {} });
      assert.equal(res.statusCode, 403, `${path} ${JSON.stringify(headers)}: ${res.body}`);
    }
  }
});

test("internal key gets 202 on both routes and the mail is queued", { skip: SKIP }, async () => {
  const to = addr("internal");
  const send = await app.inject({
    method: "POST",
    url: "/api/comms/send",
    headers: INTERNAL,
    payload: { channel: "email", recipient: to, template: "welcome", data: { name: "Sam" } },
  });
  assert.equal(send.statusCode, 202, send.body);
  assert.equal(send.json().status, "queued");

  const email = await app.inject({
    method: "POST",
    url: "/api/comms/email",
    headers: INTERNAL,
    payload: { to, subject: "Ops notice", textBody: "hello" },
  });
  assert.equal(email.statusCode, 202, email.body);
  assert.equal((await outboxRowsFor(to)).length, 2);
});

test("a comma-separated recipient list is refused", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/email",
    headers: INTERNAL,
    payload: { to: `${addr("a")}, ${addr("b")}`, subject: "x", textBody: "y" },
  });
  assert.equal(res.statusCode, 400, res.body);
});

test("PLATFORM_ADMIN with a template gets 202; raw htmlBody gets 400", { skip: SKIP }, async () => {
  const token = await tokenFor("PLATFORM_ADMIN");
  const to = addr("admin");
  const ok = await app.inject({
    method: "POST",
    url: "/api/comms/email",
    headers: { authorization: `Bearer ${token}` },
    payload: { to, template: "welcome", data: { name: "Ada" } },
  });
  assert.equal(ok.statusCode, 202, ok.body);

  const viaSend = await app.inject({
    method: "POST",
    url: "/api/comms/send",
    headers: { authorization: `Bearer ${token}` },
    payload: { channel: "email", recipient: to, template: "welcome", data: { name: "Ada" } },
  });
  assert.equal(viaSend.statusCode, 202, viaSend.body);

  const raw = await app.inject({
    method: "POST",
    url: "/api/comms/email",
    headers: { authorization: `Bearer ${token}` },
    payload: { to, subject: "hi", htmlBody: "<p>raw</p>" },
  });
  assert.equal(raw.statusCode, 400, raw.body);

  const secretTemplate = await app.inject({
    method: "POST",
    url: "/api/comms/email",
    headers: { authorization: `Bearer ${token}` },
    payload: { to, template: "password_reset", data: { resetUrl: "https://evil.test" } },
  });
  assert.equal(secretTemplate.statusCode, 400, secretTemplate.body);

  assert.equal((await outboxRowsFor(to)).length, 2);

  // The audit row names the admin as the actor.
  const { auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const messageId = ok.json().messageId as string;
  const [audit] = await db.select().from(auditEvents).where(eq(auditEvents.resourceId, messageId));
  assert.equal(audit?.eventType, "NOTIFICATION_QUEUED");
  assert.equal((audit?.details as any)?.actor?.kind, "platform_admin");
  assert.ok(audit?.userId, "actor user id recorded");
});

test("support-ack: internal key queues 202 and dedupes on the request id", { skip: SKIP }, async () => {
  const requestId = `B04-${RUN}-1`;
  const to = addr("support");
  const payload = { to, requestId, name: "Jordan <b>Lee</b>", subject: "Help adding a learner" };
  const first = await app.inject({ method: "POST", url: "/api/comms/internal/support-ack", headers: INTERNAL, payload });
  assert.equal(first.statusCode, 202, first.body);
  assert.equal(first.json().status, "queued");
  assert.ok(first.json().messageId);

  const second = await app.inject({ method: "POST", url: "/api/comms/internal/support-ack", headers: INTERNAL, payload });
  assert.equal(second.statusCode, 202, second.body);
  assert.equal(second.json().messageId, first.json().messageId);

  const rows = await outboxRowsFor(to);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dedupeKey, `support-ack-${requestId}`);
  assert.equal(rows[0].tag, "help_center_support_ack");
  assert.match(rows[0].subject, new RegExp(requestId));
  assert.ok(!String(rows[0].htmlBody).includes("<b>Lee</b>"), "requester text is escaped");
});

test("support-ack: no key or a wrong key is refused", { skip: SKIP }, async () => {
  const payload = { to: addr("support-anon"), requestId: `B04-${RUN}-2` };
  for (const headers of [{}, { "x-internal-key": "wrong" }, { authorization: `Bearer ${await tokenFor("PLATFORM_ADMIN")}` }]) {
    const res = await app.inject({ method: "POST", url: "/api/comms/internal/support-ack", headers, payload });
    assert.ok([401, 403].includes(res.statusCode), `${JSON.stringify(headers)} -> ${res.statusCode}`);
  }
  assert.equal((await outboxRowsFor(payload.to)).length, 0);
});

test("support-ack: an invalid request id is a 400", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/support-ack",
    headers: INTERNAL,
    payload: { to: addr("support-bad"), requestId: "../../etc" },
  });
  assert.equal(res.statusCode, 400, res.body);
});

test("PLATFORM_ADMIN relay is rate limited per caller", { skip: SKIP }, async () => {
  const token = await tokenFor("PLATFORM_ADMIN");
  let limited: any = null;
  for (let i = 0; i < 40 && !limited; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/email",
      headers: { authorization: `Bearer ${token}` },
      payload: { to: addr(`rl${i}`), template: "welcome", data: {} },
    });
    if (res.statusCode === 429) limited = res;
    else assert.equal(res.statusCode, 202, res.body);
  }
  assert.ok(limited, "a burst past the admin limit is refused");
  assert.ok(limited.headers["retry-after"]);
});
