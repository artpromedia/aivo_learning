/**
 * B05 item 8 — identity-svc posts /api/comms/internal/mfa-recovery-used
 * after a backup-code sign-in (services/identity-svc/src/routes/auth.ts); the
 * route did not exist, so the security notice was a silent 404.
 *
 *   - the internal key is required (401 otherwise);
 *   - identity-svc's exact payload { to, name, remaining } queues the
 *     mfa_recovery_used template, which carries no code or token link;
 *   - the identity-svc caller still targets this path with these fields.
 * Outbox part skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderKnownTemplate } from "../src/lib/templates.js";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = "b05-mfa-recovery-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const INTERNAL = { "x-internal-key": "b05-mfa-recovery-internal-token" };
const PATH = "/api/comms/internal/mfa-recovery-used";

let db: any;
let app: any;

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
  await db.execute(sql`DELETE FROM email_outbox WHERE to_email LIKE ${`recovery-%-${RUN}@example.test`}`);
  await (db as any).$client?.end?.();
});

test("identity-svc still calls this path with { to, name, remaining } and the internal key", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../../identity-svc/src/routes/auth.ts", import.meta.url)),
    "utf8",
  );
  const at = src.indexOf(PATH);
  assert.ok(at > 0, "identity-svc caller present");
  const call = src.slice(at, at + 400);
  assert.match(call, /"x-internal-key"/);
  assert.match(call, /JSON\.stringify\(\{\s*to:[^,]+,\s*name:[^,]+,\s*remaining\s*\}\)/);
});

test("the template tells the user what happened and how to secure the account, with no secret", () => {
  const r = renderKnownTemplate("mfa_recovery_used", { name: "Pat", remaining: 3 })!;
  assert.ok(r, "registered template");
  assert.match(r.subject, /backup code was used/i);
  assert.match(r.text, /3 backup codes left/);
  assert.match(r.text, /change your password/i);
  const none = renderKnownTemplate("mfa_recovery_used", { remaining: 0 })!;
  assert.match(none.text, /no backup codes left/i);
  const hrefs = [...r.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
  assert.ok(hrefs.every((h) => !/token|code=/i.test(h)), `no token links: ${hrefs.join(", ")}`);
});

test("missing or wrong internal key → 401", { skip: SKIP }, async () => {
  const payload = { to: `recovery-anon-${RUN}@example.test`, name: "Pat", remaining: 2 };
  assert.equal((await app.inject({ method: "POST", url: PATH, payload })).statusCode, 401);
  assert.equal(
    (await app.inject({ method: "POST", url: PATH, headers: { "x-internal-key": "nope" }, payload })).statusCode,
    401,
  );
});

test("identity-svc's payload queues the security notice", { skip: SKIP }, async () => {
  const to = `recovery-ok-${RUN}@example.test`;
  const res = await app.inject({ method: "POST", url: PATH, headers: INTERNAL, payload: { to, name: "Pat", remaining: 2 } });
  assert.equal(res.statusCode, 202, res.body);
  assert.equal(res.json().status, "queued");
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`UPDATE email_outbox SET next_retry_at = '2999-01-01T00:00:00Z' WHERE to_email = ${to} AND status = 'pending'`);
  const r = await db.execute(sql`SELECT template_alias, template_model, tag FROM email_outbox WHERE to_email = ${to}`);
  const row = (r.rows ?? r)[0];
  assert.equal(row.template_alias, "mfa_recovery_used");
  assert.deepEqual(row.template_model, { name: "Pat", remaining: 2 });

  const bad = await app.inject({ method: "POST", url: PATH, headers: INTERNAL, payload: { to: "a@x.test, b@x.test" } });
  assert.equal(bad.statusCode, 400);
});
