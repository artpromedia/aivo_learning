/**
 * adaptiveBaselineV2 kill-switch: both flag states are supported workflows.
 *   ON (default; unset counts as on) — /api/baseline/* proceeds to
 *          auth/handlers (the production path).
 *   OFF (explicit false only) — /api/baseline/* answers 503
 *          feature_disabled, which the web onboarding client routes to the
 *          legacy local baseline.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerBaselineRunRoutes } from "../src/routes/baseline-run.js";

async function buildApp() {
  const app = Fastify({ logger: false });
  await registerBaselineRunRoutes(app);
  await app.ready();
  return app;
}

test("flag explicitly OFF: baseline routes answer 503 feature_disabled", async () => {
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "false";
  const app = await buildApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/baseline/learner-1/start",
      payload: {},
    });
    assert.equal(res.statusCode, 503);
    const body = res.json();
    assert.equal(body.error, "feature_disabled");
    assert.equal(body.feature, "adaptiveBaselineV2");
  } finally {
    await app.close();
    delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  }
});

test("flag UNSET: manifest default is ON (kill-switch, not rollout gate)", async () => {
  // An environment that fails to mount the flag configmap must not silently
  // lock out the shipped production baseline — unset behaves as enabled.
  delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  const app = await buildApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/baseline/learner-1/start",
      payload: {},
    });
    assert.notEqual(res.statusCode, 503, "unset must not trip the kill-switch");
  } finally {
    await app.close();
  }
});

test("flag ON: baseline routes pass the kill-switch (reach auth, not 503)", async () => {
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const app = await buildApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/baseline/learner-1/start",
      payload: {},
    });
    assert.notEqual(res.statusCode, 503, "must not be blocked by the kill-switch");
    assert.equal(res.statusCode, 401, "unauthenticated request reaches the auth layer");
  } finally {
    await app.close();
    delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  }
});
