/**
 * WS5 — internal status-page subscriber notification route:
 *   POST /api/comms/internal/status-notification
 * Called by status-page-svc when an incident opens/resolves or maintenance is
 * scheduled. Locks in: internal-key auth (fail-closed), payload validation
 * (to/kind/title + known kinds only), and the honest dev path when the email
 * provider is unconfigured (logged_only — never a fake "sent").
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerNotificationRoutes } from "../src/routes/notifications.js";

const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
const URL_PATH = "/api/comms/internal/status-notification";

async function makeApp() {
  const app = Fastify({ logger: false });
  // db is only touched on the real-send audit path, which these pure tests
  // never reach (no POSTMARK_API_TOKEN in the test environment).
  registerNotificationRoutes(app, null as never);
  await app.ready();
  return app;
}

test("rejects a request without the internal service key", async () => {
  const app = await makeApp();
  const res = await app.inject({
    method: "POST",
    url: URL_PATH,
    payload: { to: "sub@example.com", kind: "incident_created", title: "DB outage" },
  });
  assert.equal(res.statusCode, 401);
  await app.close();
});

test("requires to, kind and title", async () => {
  const app = await makeApp();
  const res = await app.inject({
    method: "POST",
    url: URL_PATH,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { to: "sub@example.com" },
  });
  assert.equal(res.statusCode, 400);
  await app.close();
});

test("rejects unknown notification kinds", async () => {
  const app = await makeApp();
  const res = await app.inject({
    method: "POST",
    url: URL_PATH,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { to: "sub@example.com", kind: "party_invitation", title: "x" },
  });
  assert.equal(res.statusCode, 400);
  await app.close();
});

test("answers logged_only (never a fake send) when email is unconfigured", async () => {
  const app = await makeApp();
  const res = await app.inject({
    method: "POST",
    url: URL_PATH,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: {
      to: "sub@example.com",
      kind: "maintenance_scheduled",
      title: "DB upgrade",
      scheduledStart: "2026-08-16T02:00:00.000Z",
      scheduledEnd: "2026-08-16T03:00:00.000Z",
      statusPageUrl: "https://help.aivolearning.com/status",
    },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.status, "logged_only");
  assert.match(body.subject, /Scheduled maintenance: DB upgrade/);
  await app.close();
});
