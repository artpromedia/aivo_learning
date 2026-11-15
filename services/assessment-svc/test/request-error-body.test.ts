/**
 * The service error handler never echoes an unhandled error's message in a
 * 5xx body. A database driver error's message is the failed query WITH its
 * parameters — for a baseline write that is the learner's serialized run
 * state (θ, per-item correctness, access context) — and a 500 used to hand
 * it straight back to the caller. Client errors (4xx: validation, typed
 * refusals thrown with a statusCode) keep their message.
 *
 * No database: `buildApp` is driven with a db double whose every query throws.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

/** The message shape drizzle's query error carries: the SQL, then its parameters. */
const DRIVER_MESSAGE =
  'Failed query: update "adaptive_baseline_sessions" set "status" = $1, "state" = $2 where "id" = $3\n' +
  'params: in_progress,{"run":{"theta":-0.771,"administered":[{"itemId":"reading-2-author-purpose-06","correct":false}]}}';

test("a 500 answers a generic body, never the driver message; a 4xx keeps its message", async () => {
  const tokenWas = process.env.INTERNAL_SERVICE_TOKEN;
  // The internal route fails closed without a configured token (X8), so the
  // probe presents one; the assertion is about the 500 body, not the auth.
  process.env.INTERNAL_SERVICE_TOKEN = "synthetic-assessment-internal-token-0123";
  const { buildApp } = await import("../src/index.js");
  const failingDb = {
    select() {
      throw new Error(DRIVER_MESSAGE);
    },
  };
  const app = await buildApp(failingDb as any);
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/internal/outbox-backlog",
      headers: { "x-service-token": "synthetic-assessment-internal-token-0123" },
    });
    assert.equal(res.statusCode, 500, res.body);
    assert.deepEqual(res.json(), { error: "Internal Server Error" });
    assert.doesNotMatch(res.body, /theta|administered|params|Failed query/);

    // Fastify's own 4xx (schema validation) still says what was wrong.
    const invalid = await app.inject({
      method: "POST",
      url: "/api/baseline/some-learner/respond",
      headers: { authorization: "Bearer not-a-token" },
      payload: {},
    });
    assert.equal(invalid.statusCode, 400, invalid.body);
    assert.match((invalid.json() as { error: string }).error, /sessionId/);
  } finally {
    await app.close();
    if (tokenWas === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = tokenWas;
  }
});
