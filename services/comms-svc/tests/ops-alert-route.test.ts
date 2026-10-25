/**
 * B05 item 9 — comms-svc side of the status-page-svc ops-alert contract
 * (status-page-svc/tests/ops-alert-contract.test.ts is the other side).
 * status-page-svc used to post /api/comms/alerts/admin with x-service-token,
 * a route that never existed, so service-down alerts were never sent.
 *
 *   - the status-page body { severity, title, message, source } with
 *     x-internal-key queues one email to OPS_ALERT_EMAIL;
 *   - the old header alone is refused; the old path is still a 404;
 *   - in production with no recipient configured the route answers 503.
 * Skipped without DATABASE_URL (outbox + rate_limits).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = "b05-ops-alert-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const OPS = `ops-${RUN}@example.test`;
const PATH = "/api/comms/internal/ops-alert";
const BODY = {
  severity: "critical",
  title: "Service down: tutor-svc",
  message: "Health check failed 3 consecutive times for tutor-svc.",
  source: `status-page-svc-${RUN}`,
};

let db: any;
let app: any;

before(async () => {
  if (SKIP) return;
  process.env.OPS_ALERT_EMAIL = OPS;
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
  await db.execute(sql`DELETE FROM email_outbox WHERE to_email = ${OPS}`);
  await (db as any).$client?.end?.();
});

test("status-page-svc's sender targets this route", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../../status-page-svc/src/statuspage/ops-alert.ts", import.meta.url)),
    "utf8",
  );
  assert.ok(src.includes(`OPS_ALERT_PATH = "${PATH}"`));
  assert.match(src, /"x-internal-key"/);
});

test("the status-page payload queues one ops email to OPS_ALERT_EMAIL", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: PATH,
    headers: { "x-internal-key": "b05-ops-alert-internal-token" },
    payload: BODY,
  });
  assert.equal(res.statusCode, 202, res.body);
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`UPDATE email_outbox SET next_retry_at = '2999-01-01T00:00:00Z' WHERE to_email = ${OPS} AND status = 'pending'`);
  const r = await db.execute(sql`SELECT subject, text_body, tag FROM email_outbox WHERE to_email = ${OPS}`);
  const rows = r.rows ?? r;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tag, "ops_alert");
  assert.equal(rows[0].subject, "[AIVO Ops CRITICAL] Service down: tutor-svc");
  assert.match(rows[0].text_body, /Health check failed 3 consecutive times/);
});

test("the old x-service-token header is refused and the old path does not exist", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: PATH,
    headers: { "x-service-token": "b05-ops-alert-internal-token", "x-internal-service": "status-page-svc" },
    payload: BODY,
  });
  assert.equal(res.statusCode, 401);
  const old = await app.inject({ method: "POST", url: "/api/comms/alerts/admin", payload: BODY });
  assert.equal(old.statusCode, 404);
});

test("production with no ops recipient → 503 instead of a silent drop", { skip: SKIP }, async () => {
  const saved = { ops: process.env.OPS_ALERT_EMAIL, support: process.env.SUPPORT_EMAIL, env: process.env.NODE_ENV };
  delete process.env.OPS_ALERT_EMAIL;
  delete process.env.SUPPORT_EMAIL;
  process.env.NODE_ENV = "production";
  try {
    const res = await app.inject({
      method: "POST",
      url: PATH,
      headers: { "x-internal-key": "b05-ops-alert-internal-token" },
      payload: { ...BODY, source: `${BODY.source}-prod` },
    });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().error, "ops_alert_recipient_unconfigured");
  } finally {
    process.env.OPS_ALERT_EMAIL = saved.ops;
    if (saved.support !== undefined) process.env.SUPPORT_EMAIL = saved.support;
    process.env.NODE_ENV = saved.env;
  }
});
