/**
 * B05 (G-063) — List-Unsubscribe + RFC 8058 one-click unsubscribe.
 *
 *   - non-transactional (reminder) mail carries List-Unsubscribe pointing at
 *     the BFF path of the public route, plus List-Unsubscribe-Post; the footer
 *     link is the same signed URL; transactional mail carries neither;
 *   - the one-click POST records a (recipient, category) suppression that
 *     the delivery policy then honours, for that category only;
 *   - replaying the token is idempotent; a forged token is a 400;
 *   - GET never unsubscribes (mail scanners prefetch links).
 * DB-backed parts skip without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.INTERNAL_SERVICE_KEY = "b05-unsubscribe-internal-key";
process.env.APP_URL = "https://app.example.test";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";

const {
  listUnsubscribeHeaders,
  mintUnsubscribeToken,
  normalizedAddressHash,
  verifyUnsubscribeToken,
  withUnsubscribeLink,
} = await import("../src/lib/unsubscribe.js");
const { _sendEmailDirect } = await import("../src/lib/postmark.js");
const { _sendEmailViaSendgrid } = await import("../src/providers/sendgrid.js");
const { renderTemplate } = await import("../src/lib/templates.js");

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const BFF = "https://app.example.test/api/bff/comms/api/comms/public/unsubscribe?token=";

function tokenFromHeader(value: string): string {
  const m = value.match(/<https:[^>]*\?token=([^>]+)>/);
  assert.ok(m, value);
  return decodeURIComponent(m![1]!);
}

test("reminder mail carries List-Unsubscribe (HTTPS via the BFF + mailto) and One-Click", async () => {
  const calls: any[] = [];
  const client = {
    sendEmail: async (m: any) => {
      calls.push(m);
      return { ErrorCode: 0, MessageID: "pm-1" };
    },
  } as any;
  await _sendEmailDirect({ to: "Teammate@Example.test", subject: "s", htmlBody: "<p>x</p>", tag: "contribution_nudge" }, client);
  const headers = Object.fromEntries((calls[0].Headers as Array<{ Name: string; Value: string }>).map((h) => [h.Name, h.Value]));
  assert.ok(headers["List-Unsubscribe"]!.startsWith(`<${BFF}`), headers["List-Unsubscribe"]);
  assert.match(headers["List-Unsubscribe"]!, /, <mailto:[^>]+\?subject=unsubscribe%20team_reminders>$/);
  assert.equal(headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const claim = verifyUnsubscribeToken(tokenFromHeader(headers["List-Unsubscribe"]!));
  assert.deepEqual(claim, { addressHash: normalizedAddressHash("teammate@example.test"), category: "team_reminders" });
  assert.ok(!headers["List-Unsubscribe"]!.toLowerCase().includes("teammate"), "the address never rides the URL");

  const bodies: any[] = [];
  const fetchImpl = (async (_u: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 202, headers: { "x-message-id": "sg-1" } });
  }) as unknown as typeof fetch;
  await _sendEmailViaSendgrid(
    { to: "Teammate@Example.test", subject: "s", htmlBody: "<p>x</p>", tag: "contribution_nudge" },
    fetchImpl,
    { ...process.env, SENDGRID_API_KEY: "SG.x" },
  );
  assert.equal(bodies[0].headers["List-Unsubscribe"], headers["List-Unsubscribe"], "same URL on both providers");
  assert.equal(bodies[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("transactional mail (password reset, IEP, invite) carries no List-Unsubscribe", () => {
  for (const tag of ["password_reset", "iep_update", "parent_invite", "mfa_code", undefined]) {
    assert.deepEqual(listUnsubscribeHeaders(tag, "p@example.test"), {}, String(tag));
  }
});

test("footer link is the same signed URL; newsletter no longer says 'reply STOP'", () => {
  const data = withUnsubscribeLink("newsletter_confirmation", "n@example.test", {});
  const r = renderTemplate("newsletter_confirmation", data);
  assert.ok(!/reply(ing)? STOP/i.test(r.html + r.text));
  const header = listUnsubscribeHeaders("newsletter_confirmation", "n@example.test")["List-Unsubscribe"]!;
  const link = `${BFF}${encodeURIComponent(tokenFromHeader(header))}`;
  assert.ok(r.html.includes(link), "html footer link");
  assert.ok(r.text.includes(link), "text part link");

  const nudge = renderTemplate("contribution_nudge", withUnsubscribeLink("contribution_nudge", "t@example.test", { contributeUrl: "https://app.example.test/accept-invite?invite=i1" }));
  assert.ok(nudge.html.includes("turn them off"));
  assert.ok(nudge.html.includes("/api/bff/comms/api/comms/public/unsubscribe?token="));
});

test("tokens: tampering, another key, garbage and over-long input are rejected", () => {
  const token = mintUnsubscribeToken("a@example.test", "marketing");
  assert.ok(verifyUnsubscribeToken(token));
  const [v, payload, sig] = token.split(".");
  const flipped = sig!.slice(0, -2) + (sig!.endsWith("AA") ? "BB" : "AA");
  assert.equal(verifyUnsubscribeToken(`${v}.${payload}.${flipped}`), null);
  const otherPayload = Buffer.from(JSON.stringify({ h: normalizedAddressHash("victim@example.test"), c: "marketing" })).toString("base64url");
  assert.equal(verifyUnsubscribeToken(`${v}.${otherPayload}.${sig}`), null, "payload swap");
  assert.equal(verifyUnsubscribeToken(mintUnsubscribeToken("a@example.test", "marketing", { INTERNAL_SERVICE_KEY: "other" } as any)), null);
  for (const bad of ["", "v1..", "garbage", "v2.a.b", "x".repeat(600), 42, null]) {
    assert.equal(verifyUnsubscribeToken(bad as any), null, String(bad).slice(0, 20));
  }
});

// ─── public route (DB) ──────────────────────────────────────────────────────

async function setup() {
  const { createDb } = await import("@aivo/db");
  const db = createDb(url!);
  const Fastify = (await import("fastify")).default;
  const { registerUnsubscribeRoutes } = await import("../src/routes/unsubscribe.js");
  const app = Fastify({ logger: false });
  registerUnsubscribeRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function suppressionsFor(db: any, address: string) {
  const { sql } = await import("drizzle-orm");
  const r = (await db.execute(sql`SELECT category, reason, source FROM email_suppressions WHERE address_hash = ${normalizedAddressHash(address)}`)) as any;
  return r.rows ?? r;
}

async function cleanup(db: any, address: string) {
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM email_suppressions WHERE address_hash = ${normalizedAddressHash(address)}`);
}

test("one-click POST unsubscribes; replay is idempotent; the policy honours that category only", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const address = `unsub-${RUN}@example.test`;
  try {
    const token = mintUnsubscribeToken(address, "team_reminders");
    const oneClick = () =>
      app.inject({
        method: "POST",
        url: `/api/comms/public/unsubscribe?token=${encodeURIComponent(token)}`,
        headers: { "content-type": "application/x-www-form-urlencoded" },
        payload: "List-Unsubscribe=One-Click",
      });
    const first = await oneClick();
    assert.equal(first.statusCode, 200, first.body);
    assert.deepEqual(first.json(), { status: "unsubscribed", category: "team_reminders" });
    const again = await oneClick();
    assert.equal(again.statusCode, 200);
    assert.deepEqual(again.json(), { status: "unsubscribed", category: "team_reminders" });
    const rows = await suppressionsFor(db, address);
    assert.equal(rows.length, 1, "replay does not duplicate");
    assert.equal(rows[0].category, "team_reminders");
    assert.equal(rows[0].reason, "unsubscribe_link");

    const { findSuppression } = await import("../src/lib/email-suppression.js");
    assert.ok(await findSuppression(db, address.toUpperCase(), "contribution_nudge"), "same category is blocked");
    assert.equal(await findSuppression(db, address, "brain_changes_reminder"), null, "another category still flows");
    assert.equal(await findSuppression(db, address, "iep_update"), null, "transactional mail still flows");

    const { deliverEmailWithPolicy } = await import("../src/lib/email-delivery-policy.js");
    let sends = 0;
    const out = await deliverEmailWithPolicy(
      db,
      {
        id: crypto.randomUUID(), send_kind: "raw", to_email: address, subject: "s", html_body: "h", text_body: "t",
        template_alias: null, template_model: null, tag: "contribution_nudge", reply_to: null, metadata: null,
        attempt: 0, max_attempts: 6, created_at: new Date(),
      },
      async () => {
        sends++;
        return {};
      },
    );
    assert.equal(out.status, "suppressed");
    assert.equal((out as any).reason, "recipient_unsubscribed");
    assert.equal(sends, 0);
  } finally {
    await cleanup(db, address);
    await app.close();
    await (db as any).$client?.end?.();
  }
});

test("token in a form body works (confirm button); forged token → 400; GET never unsubscribes", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const address = `unsub-get-${RUN}@example.test`;
  try {
    const token = mintUnsubscribeToken(address, "marketing");

    const get = await app.inject({ method: "GET", url: `/api/comms/public/unsubscribe?token=${encodeURIComponent(token)}` });
    assert.equal(get.statusCode, 200);
    assert.deepEqual(get.json(), { status: "confirm_required", category: "marketing" });
    const page = await app.inject({
      method: "GET",
      url: `/api/comms/public/unsubscribe?token=${encodeURIComponent(token)}`,
      headers: { accept: "text/html" },
    });
    assert.equal(page.statusCode, 200);
    assert.match(String(page.headers["content-type"]), /text\/html/);
    assert.match(page.body, /<form method="post">/);
    assert.equal((await suppressionsFor(db, address)).length, 0, "GET wrote nothing");

    const forged = token.slice(0, -3) + (token.endsWith("abc") ? "xyz" : "abc");
    for (const t of [forged, "nope", ""]) {
      const res = await app.inject({
        method: "POST",
        url: `/api/comms/public/unsubscribe?token=${encodeURIComponent(t)}`,
        headers: { "content-type": "application/x-www-form-urlencoded" },
        payload: "List-Unsubscribe=One-Click",
      });
      assert.equal(res.statusCode, 400, t);
      assert.deepEqual(res.json(), { error: "invalid_token" });
    }
    assert.equal((await app.inject({ method: "GET", url: "/api/comms/public/unsubscribe?token=nope" })).statusCode, 400);
    assert.equal((await suppressionsFor(db, address)).length, 0);

    const viaForm = await app.inject({
      method: "POST",
      url: "/api/comms/public/unsubscribe",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "text/html" },
      payload: `token=${encodeURIComponent(token)}`,
    });
    assert.equal(viaForm.statusCode, 200);
    assert.match(viaForm.body, /unsubscribed/i);
    assert.equal((await suppressionsFor(db, address))[0].category, "marketing");
  } finally {
    await cleanup(db, address);
    await app.close();
    await (db as any).$client?.end?.();
  }
});

test("contribution-nudge route: no recipient address in any link, footer link = header URL", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(url!);
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(db);
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  const to = `nudge-${RUN}@example.test`;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/internal/contribution-nudge",
      headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY! },
      payload: { to, kind: "teacher", inviteId: "11111111-2222-3333-4444-555555555555", learnerName: "Sky", inviterName: "Pat" },
    });
    assert.equal(res.statusCode, 200, res.body);
    await db.execute(sql`UPDATE email_outbox SET next_retry_at = '2999-01-01T00:00:00Z' WHERE to_email = ${to} AND status = 'pending'`);
    const r = (await db.execute(sql`SELECT html_body, text_body FROM email_outbox WHERE to_email = ${to}`)) as any;
    const row = (r.rows ?? r)[0];
    const blob = `${row.html_body}\n${row.text_body}`;
    assert.ok(!blob.includes(encodeURIComponent(to)) && !blob.includes(to), "address not in any link");
    assert.ok(blob.includes("/accept-invite?invite=11111111-2222-3333-4444-555555555555"));
    const header = listUnsubscribeHeaders("contribution_nudge", to)["List-Unsubscribe"]!;
    assert.ok(row.html_body.includes(`${encodeURIComponent(tokenFromHeader(header))}`), "footer uses the header's token");
    assert.ok(!blob.includes("/notifications/unsubscribe"), "old dead unsubscribe page is gone");
  } finally {
    await db.execute(sql`DELETE FROM email_outbox WHERE to_email = ${to}`);
    setEmailOutboxDb(null);
    await app.close();
    await (db as any).$client?.end?.();
  }
});
