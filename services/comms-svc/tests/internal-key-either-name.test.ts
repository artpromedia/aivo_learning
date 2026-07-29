/**
 * Internal-route shared-secret resolution — the verify-email (and sibling)
 * routes must accept the secret under EITHER env name.
 *
 * The strict INTERNAL_SERVICE_KEY-only comparison silently 401'd every
 * dispatch from a sender configured with only INTERNAL_SERVICE_TOKEN — the
 * exact drift @aivo/security's internal-service-token module was built to
 * end (and which the invite routes already adopted). Off-production the
 * helper accepts BOTH legacy dev fallbacks, so presenting the TOKEN-path
 * fallback here proves the route went through matchesInternalServiceToken
 * rather than the old single-name check (which only knew the KEY fallback).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerNotificationRoutes } from "../src/routes/notifications.js";

async function buildApp(): Promise<ReturnType<typeof Fastify>> {
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, {} as unknown);
  await app.ready();
  return app;
}

const TOKEN_PATH_DEV_FALLBACK = "aivo-internal-dev-token";
const KEY_PATH_DEV_FALLBACK = "aivo-internal-dev-key";

test("verify-email accepts the TOKEN-name secret (either-name resolution)", async () => {
  const app = await buildApp();
  for (const secret of [KEY_PATH_DEV_FALLBACK, TOKEN_PATH_DEV_FALLBACK]) {
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/internal/verify-email",
      headers: { "x-internal-key": secret },
      payload: { to: "parent@example.test", verifyUrl: "https://aivolearning.com/verify-email?token=t" },
    });
    assert.notEqual(res.statusCode, 401, `secret "${secret}" must be accepted: ${res.body}`);
  }
  await app.close();
});

test("verify-email still rejects a missing or wrong secret", async () => {
  const app = await buildApp();
  const missing = await app.inject({
    method: "POST",
    url: "/api/comms/internal/verify-email",
    payload: { to: "parent@example.test", verifyUrl: "https://aivolearning.com/verify-email?token=t" },
  });
  assert.equal(missing.statusCode, 401);
  const wrong = await app.inject({
    method: "POST",
    url: "/api/comms/internal/verify-email",
    headers: { "x-internal-key": "not-the-secret" },
    payload: { to: "parent@example.test", verifyUrl: "https://aivolearning.com/verify-email?token=t" },
  });
  assert.equal(wrong.statusCode, 401);
  await app.close();
});
