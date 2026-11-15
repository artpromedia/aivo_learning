/**
 * Round-one review follow-up: sendPushSchema listed a 404 that POST
 * /api/comms/push no longer sends (X28 answers an unknown user with the same
 * 403 as a user in another tenant). The response map lists exactly what the
 * route and its preHandler send: 200, 400 (missing userId/title), 401 / 403
 * (requireAdmin; the tenant fence), 429 (the relay rate limit).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sendPushSchema } from "../src/routes/schemas.js";

test("sendPushSchema lists exactly the statuses the push route sends — no 404", () => {
  assert.deepEqual(Object.keys(sendPushSchema.response).sort(), ["200", "400", "401", "403", "429"]);
  assert.doesNotMatch(sendPushSchema.summary, /stub/i);
});
