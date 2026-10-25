/**
 * B05 (G-043) — SendGrid Signed Event Webhook.
 *
 * Signatures come from a locally generated P-256 key pair, signed the way
 * SendGrid signs: ECDSA/SHA-256 over `timestamp + rawBody`, base64 DER.
 *
 *   - a valid signature applies the events; a bounce marks the outbox row
 *     bounced and suppresses future sends to that address (DB part);
 *   - a tampered body, a stale timestamp, a missing signature and an unset
 *     key (in production) all answer 401 and record nothing;
 *   - Mailgun now enforces the same 5-minute timestamp window.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  normalizeSendgrid,
  parseSendgridPublicKey,
  registerEmailEventsRoutes,
  type NormalizedEmailEvent,
} from "../src/routes/webhook-email-events.js";

const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const PUBLIC_KEY_B64 = publicKey.export({ format: "der", type: "spki" }).toString("base64");

const ORIG_ENV = { ...process.env };
function restoreEnv() {
  process.env = { ...ORIG_ENV };
}

function sign(body: string, timestamp: string, key = privateKey): string {
  return crypto.sign("sha256", Buffer.from(timestamp + body, "utf8"), key).toString("base64");
}

function nowSeconds(): string {
  return String(Math.floor(Date.now() / 1000));
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const app = Fastify();
  const recorded: NormalizedEmailEvent[] = [];
  registerEmailEventsRoutes(app, {
    recordEvent: async (e) => {
      recorded.push(e);
    },
  });
  await app.ready();
  return { app, recorded };
}

function post(app: any, body: string, headers: Record<string, string>) {
  return app.inject({
    method: "POST",
    url: "/api/comms/webhook/email-events",
    headers: { "content-type": "application/json", "x-email-provider": "sendgrid", ...headers },
    payload: body,
  });
}

function signedHeaders(body: string, timestamp = nowSeconds()) {
  return {
    "x-twilio-email-event-webhook-signature": sign(body, timestamp),
    "x-twilio-email-event-webhook-timestamp": timestamp,
  };
}

const EVENTS = JSON.stringify([
  { email: "bounce@example.test", event: "bounce", type: "bounce", sg_message_id: "abc123.filterdrecv-1", timestamp: 1_790_000_000 },
  { email: "ok@example.test", event: "delivered", sg_message_id: "def456.filterdrecv-2", timestamp: 1_790_000_001 },
  { email: "ok@example.test", event: "processed", sg_message_id: "def456.filterdrecv-2", timestamp: 1_790_000_000 },
]);

test("sendgrid: a valid signature applies the recognised events", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app, recorded } = await bootstrap();
  try {
    const res = await post(app, EVENTS, signedHeaders(EVENTS));
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { ok: true, events: 2 });
    assert.equal(recorded.length, 2, "processed is ignored");
    assert.equal(recorded[0]!.provider, "sendgrid");
    assert.equal(recorded[0]!.type, "bounced");
    assert.equal(recorded[0]!.messageId, "sendgrid:abc123", "joins on the outbox's sendgrid:<X-Message-Id>");
    assert.deepEqual(recorded[0]!.suppression, { scope: "all", reason: "bounce" });
    assert.equal(recorded[1]!.type, "delivered");
    assert.equal(recorded[1]!.suppression, undefined);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: the console URL form (?provider=sendgrid, no custom header) is recognised", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app, recorded } = await bootstrap();
  try {
    for (const target of ["/api/comms/webhook/email-events?provider=sendgrid", "/api/comms/webhook/email-events"]) {
      const res = await app.inject({
        method: "POST",
        url: target,
        headers: { "content-type": "application/json", ...signedHeaders(EVENTS) },
        payload: EVENTS,
      });
      assert.equal(res.statusCode, 200, `${target}: ${res.body}`);
    }
    assert.equal(recorded.length, 4);
    const unsigned = await app.inject({
      method: "POST",
      url: "/api/comms/webhook/email-events?provider=sendgrid",
      headers: { "content-type": "application/json" },
      payload: EVENTS,
    });
    assert.equal(unsigned.statusCode, 401);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: a PEM public key is accepted too", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = String(publicKey.export({ format: "pem", type: "spki" }));
  const { app, recorded } = await bootstrap();
  try {
    const res = await post(app, EVENTS, signedHeaders(EVENTS));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(recorded.length, 2);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: tampered body → 401, nothing recorded", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app, recorded } = await bootstrap();
  try {
    const headers = signedHeaders(EVENTS);
    const tampered = EVENTS.replace("bounce@example.test", "victim@example.test");
    const res = await post(app, tampered, headers);
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, "signature_invalid");
    assert.equal(recorded.length, 0);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: stale (and far-future) timestamps → 401 even when correctly signed", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app, recorded } = await bootstrap();
  try {
    const stale = String(Math.floor(Date.now() / 1000) - 6 * 60);
    assert.equal((await post(app, EVENTS, signedHeaders(EVENTS, stale))).statusCode, 401);
    const future = String(Math.floor(Date.now() / 1000) + 6 * 60);
    assert.equal((await post(app, EVENTS, signedHeaders(EVENTS, future))).statusCode, 401);
    assert.equal(recorded.length, 0);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: unsigned post, wrong key, missing timestamp → 401", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app, recorded } = await bootstrap();
  try {
    assert.equal((await post(app, EVENTS, {})).statusCode, 401);
    const other = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const ts = nowSeconds();
    assert.equal(
      (
        await post(app, EVENTS, {
          "x-twilio-email-event-webhook-signature": sign(EVENTS, ts, other.privateKey),
          "x-twilio-email-event-webhook-timestamp": ts,
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (await post(app, EVENTS, { "x-twilio-email-event-webhook-signature": sign(EVENTS, ts) })).statusCode,
      401,
    );
    assert.equal(recorded.length, 0);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: unset key in production → 401 (fail closed)", async () => {
  delete process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;
  process.env.NODE_ENV = "production";
  const { app, recorded } = await bootstrap();
  try {
    const res = await post(app, EVENTS, signedHeaders(EVENTS));
    assert.equal(res.statusCode, 401);
    assert.equal(recorded.length, 0);
    process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = "not a key";
    assert.equal((await post(app, EVENTS, signedHeaders(EVENTS))).statusCode, 401);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: a signed body that is not an event array → 400", async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { app } = await bootstrap();
  try {
    const body = JSON.stringify({ event: "bounce" });
    assert.equal((await post(app, body, signedHeaders(body))).statusCode, 400);
  } finally {
    await app.close();
    restoreEnv();
  }
});

test("sendgrid: event mapping (blocked bounce keeps the address, drops by reason, spam, unsubscribe)", () => {
  const base = { email: "a@example.test", sg_message_id: "m1.x", timestamp: 1 };
  assert.equal(normalizeSendgrid({ ...base, event: "bounce", type: "blocked" })!.suppression, undefined);
  assert.deepEqual(normalizeSendgrid({ ...base, event: "dropped", reason: "Bounced Address" })!.suppression, {
    scope: "all",
    reason: "dropped",
  });
  assert.equal(normalizeSendgrid({ ...base, event: "dropped", reason: "Spam Content" })!.suppression, undefined);
  assert.deepEqual(normalizeSendgrid({ ...base, event: "spamreport" }), {
    provider: "sendgrid",
    type: "complained",
    messageId: "sendgrid:m1",
    recipient: "a@example.test",
    occurredAt: new Date(1000).toISOString(),
    suppression: { scope: "all", reason: "spam_complaint" },
  });
  assert.deepEqual(normalizeSendgrid({ ...base, event: "unsubscribe" })!.suppression, {
    scope: "message_category",
    reason: "provider_unsubscribe",
  });
  assert.equal(normalizeSendgrid({ ...base, event: "deferred" }), null);
  assert.equal(normalizeSendgrid({ email: "a@example.test", event: "bounce" }), null, "no message id → ignored");
  assert.equal(parseSendgridPublicKey(""), null);
});

test("mailgun: a correctly signed but stale timestamp → 401 (replay protection)", async () => {
  process.env.MAILGUN_WEBHOOK_SIGNING_KEY = "key-mg";
  const { app, recorded } = await bootstrap();
  try {
    const payloadFor = (timestamp: string) => {
      const token = crypto.randomBytes(16).toString("hex");
      const signature = crypto.createHmac("sha256", "key-mg").update(timestamp + token).digest("hex");
      return JSON.stringify({
        signature: { timestamp, token, signature },
        "event-data": { event: "delivered", recipient: "to@example.test", message: { headers: { "message-id": "<x@mg>" } } },
      });
    };
    const send = (payload: string) =>
      app.inject({
        method: "POST",
        url: "/api/comms/webhook/email-events",
        headers: { "content-type": "application/json", "x-email-provider": "mailgun" },
        payload,
      });
    const stale = await send(payloadFor(String(Math.floor(Date.now() / 1000) - 10 * 60)));
    assert.equal(stale.statusCode, 401);
    assert.equal(recorded.length, 0);
    const fresh = await send(payloadFor(nowSeconds()));
    assert.equal(fresh.statusCode, 200, fresh.body);
    assert.equal(recorded.length, 1);
  } finally {
    await app.close();
    restoreEnv();
  }
});

// ─── DB: the production wiring (buildApp) records the bounce and suppresses ──

const url = process.env.DATABASE_URL;

test("sendgrid bounce through buildApp marks the row bounced and suppresses future sends", { skip: !url }, async () => {
  process.env.SENDGRID_WEBHOOK_PUBLIC_KEY = PUBLIC_KEY_B64;
  const { createDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(url!);
  const { buildApp } = await import("../src/index.js");
  const app = await buildApp(db);
  await app.ready();
  const run = crypto.randomBytes(4).toString("hex");
  const to = `sg-bounce-${run}@Example.test`;
  const sgId = `sgid${run}`;
  try {
    // A delivered row (status sent, so no concurrent drain can reserve it).
    await db.execute(sql`
      INSERT INTO email_outbox (send_kind, to_email, subject, tag, status, provider_message_id, sent_at)
      VALUES ('raw', ${to}, 'hi', 'curriculum_update', 'sent', ${`sendgrid:${sgId}`}, now())
    `);
    const body = JSON.stringify([
      { email: to, event: "bounce", type: "bounce", sg_message_id: `${sgId}.filterdrecv-9`, timestamp: Math.floor(Date.now() / 1000) },
    ]);
    const res = await post(app, body, signedHeaders(body));
    assert.equal(res.statusCode, 200, res.body);

    const rows = (await db.execute(sql`SELECT status FROM email_outbox WHERE provider_message_id = ${`sendgrid:${sgId}`}`)) as any;
    assert.equal((rows.rows ?? rows)[0].status, "bounced");

    // Replaying the same signed batch is harmless.
    assert.equal((await post(app, body, signedHeaders(body))).statusCode, 200);

    const { deliverEmailWithPolicy } = await import("../src/lib/email-delivery-policy.js");
    let sends = 0;
    const send = async () => {
      sends++;
      return { messageId: "x" };
    };
    const row = (tag: string) => ({
      id: crypto.randomUUID(),
      send_kind: "raw" as const,
      to_email: to.toLowerCase(),
      subject: "s",
      html_body: "h",
      text_body: "t",
      template_alias: null,
      template_model: null,
      tag,
      reply_to: null,
      metadata: null,
      attempt: 0,
      max_attempts: 6,
      created_at: new Date(),
    });
    const blocked = await deliverEmailWithPolicy(db, row("iep_update"), send);
    assert.equal(blocked.status, "suppressed");
    assert.equal((blocked as any).reason, "recipient_suppressed:bounce");
    assert.equal(sends, 0, "the provider is never called for a bounced address");

    // A password reset the person asked for still goes out.
    const essential = await deliverEmailWithPolicy(db, { ...row("password_reset"), send_kind: "template", template_alias: "password_reset" }, send);
    assert.equal(essential.status, "provider_accepted");
    assert.equal(sends, 1);
  } finally {
    const { normalizedAddressHash } = await import("../src/lib/unsubscribe.js");
    await db.execute(sql`DELETE FROM email_outbox WHERE provider_message_id = ${`sendgrid:${sgId}`}`);
    await db.execute(sql`DELETE FROM email_suppressions WHERE address_hash = ${normalizedAddressHash(to)}`);
    await app.close();
    await (db as any).$client?.end?.();
    restoreEnv();
  }
});
