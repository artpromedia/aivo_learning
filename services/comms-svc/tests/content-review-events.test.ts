/**
 * Qualified content review — reviewer notifications (learning-svc outbox →
 * comms-svc). Pure: no DB, no provider. With no email provider configured the
 * route must answer 503 (the outbox row retries, then dead-letters visibly)
 * instead of acknowledging a notification that never left.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

delete process.env.POSTMARK_API_TOKEN;
delete process.env.SENDGRID_API_KEY;
process.env.INTERNAL_SERVICE_TOKEN = "content-review-events-internal-token";
const KEY = process.env.INTERNAL_SERVICE_TOKEN;
const PATH = "/api/comms/internal/content-review-event";

const PAYLOAD = {
  to: "reviewer@example.test",
  reviewerName: "Dana",
  title: "Reading for evidence → science claims",
  contentKind: "cross_domain_relation",
  contentKey: "XD-ELA-SCI-002",
  groupLabel: "Science content specialist",
  leaseExpiresAt: "2026-11-16T12:00:00.000Z",
  packetUrl: "https://app.example.test/admin/content-reviews?item=XD-ELA-SCI-002",
};

let app: any;
let mod: typeof import("../src/routes/content-review-events.ts");

before(async () => {
  mod = await import("../src/routes/content-review-events.ts");
  const Fastify = (await import("fastify")).default;
  app = Fastify({ logger: false });
  // No database: every route test here stops before the send, so the audit
  // write that follows a delivered email is never reached.
  mod.registerContentReviewEventRoutes(app, null);
  await app.ready();
});

after(async () => {
  await app?.close();
});

test("assigned email names the item, group, lease end and packet — and says what approval covers", () => {
  const email = mod.contentReviewEmail("content_review.assigned", PAYLOAD);
  assert.ok(!("skip" in email));
  assert.equal(email.to, PAYLOAD.to);
  assert.equal(email.subject, `Review assigned: ${PAYLOAD.title}`);
  assert.match(email.text, /Hi Dana/);
  assert.match(email.text, /Science content specialist/);
  assert.match(email.text, /Mon, 16 Nov 2026 12:00:00 GMT/);
  assert.match(email.text, /exact wording in the review packet/);
  assert.ok(email.text.includes(PAYLOAD.packetUrl));
  assert.ok(email.html.includes(PAYLOAD.packetUrl));
});

test("lease_expiring and escalated have their own subjects; escalation says nothing was approved", () => {
  const soon = mod.contentReviewEmail("content_review.lease_expiring", PAYLOAD);
  assert.ok(!("skip" in soon));
  assert.equal(soon.subject, `Review due soon: ${PAYLOAD.title}`);
  const esc = mod.contentReviewEmail("content_review.escalated", { ...PAYLOAD, to: "ops@example.test", expiredLeases: "2" });
  assert.ok(!("skip" in esc));
  assert.equal(esc.subject, `Review escalated: ${PAYLOAD.title}`);
  assert.match(esc.text, /expire 2 times/);
  assert.match(esc.text, /Nothing has been approved/);
});

test("html escapes payload text", () => {
  const email = mod.contentReviewEmail("content_review.assigned", { ...PAYLOAD, title: "<script>x</script>" });
  assert.ok(!("skip" in email));
  assert.ok(!email.html.includes("<script>x</script>"));
});

test("no valid recipient address → skip (nothing to retry)", () => {
  assert.deepEqual(mod.contentReviewEmail("content_review.assigned", { ...PAYLOAD, to: "not-an-email" }), { skip: "no_recipient_address" });
  assert.deepEqual(mod.contentReviewEmail("content_review.assigned", { ...PAYLOAD, to: undefined }), { skip: "no_recipient_address" });
});

test("route refuses without the internal key", async () => {
  const res = await app.inject({ method: "POST", url: PATH, payload: { eventType: "content_review.assigned", payload: PAYLOAD } });
  assert.equal(res.statusCode, 401);
});

test("route acknowledges event types it does not own", async () => {
  const res = await app.inject({ method: "POST", url: PATH, headers: { "x-internal-key": KEY }, payload: { eventType: "something.else", payload: {} } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().reason, "event_type_not_handled");
});

test("route retires an unroutable event with 200 and says so", async () => {
  const res = await app.inject({ method: "POST", url: PATH, headers: { "x-internal-key": KEY }, payload: { eventType: "content_review.assigned", payload: { ...PAYLOAD, to: "" } } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { handled: false, skipped: true, reason: "no_recipient_address" });
});

test("route answers 503 when no email provider is configured (upstream retries, never a false success)", async () => {
  const res = await app.inject({ method: "POST", url: PATH, headers: { "x-internal-key": KEY }, payload: { eventType: "content_review.assigned", payload: PAYLOAD } });
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().error, "email_not_configured");
});

test("learning-svc's producer targets this route", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../../learning-svc/src/services/content-review/notifications.ts", import.meta.url)),
    "utf8",
  );
  assert.ok(src.includes(`"${PATH}"`));
});
