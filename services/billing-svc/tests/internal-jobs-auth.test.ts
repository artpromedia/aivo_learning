/**
 * billing-svc `/internal/jobs/:jobName/run-now` fails closed.
 *
 * The route used to skip authentication whenever AIVO_INTERNAL_SECRET was
 * unset, so any caller that could reach the pod could fire billing jobs
 * (trial reminders, dunning e-mails). Production and staging refuse to boot
 * without the secret (src/boot-env.ts); the route itself must still refuse
 * every call in any environment where it is missing, and compare the header
 * in constant time. Same contract as admin-svc's route (g5).
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { SafeCronHandle } from "@aivo/scheduling";
import { registerInternalJobRoutes, internalSecretMatches, INTERNAL_HEADER } from "../src/routes/internal-jobs.js";

const ORIGINAL = process.env.AIVO_INTERNAL_SECRET;
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.AIVO_INTERNAL_SECRET;
  else process.env.AIVO_INTERNAL_SECRET = ORIGINAL;
});

function harness() {
  const calls: string[] = [];
  const handle = {
    triggerOnce: async () => {
      calls.push("trial-reminders");
      return { ran: true, reason: undefined };
    },
  } as unknown as SafeCronHandle;
  const app = Fastify({ logger: false });
  registerInternalJobRoutes(app, { "trial-reminders": handle });
  return { app, calls };
}

test("no configured secret: every call is refused with 503 and no job runs", async () => {
  delete process.env.AIVO_INTERNAL_SECRET;
  const { app, calls } = harness();
  for (const headers of [{}, { [INTERNAL_HEADER]: "anything" }, { [INTERNAL_HEADER]: "" }]) {
    const res = await app.inject({ method: "POST", url: "/internal/jobs/trial-reminders/run-now", headers });
    assert.equal(res.statusCode, 503, JSON.stringify(headers));
    assert.equal(res.json().error, "internal_secret_unconfigured");
  }
  assert.deepEqual(calls, []);
  await app.close();
});

test("an empty configured secret is treated as unconfigured, never as a match for an empty header", async () => {
  process.env.AIVO_INTERNAL_SECRET = "";
  const { app, calls } = harness();
  const res = await app.inject({ method: "POST", url: "/internal/jobs/trial-reminders/run-now", headers: { [INTERNAL_HEADER]: "" } });
  assert.equal(res.statusCode, 503);
  assert.deepEqual(calls, []);
  await app.close();
});

test("configured secret: a missing or wrong header is 401 before any job lookup", async () => {
  process.env.AIVO_INTERNAL_SECRET = "s3cret-value-for-test";
  const { app, calls } = harness();
  for (const headers of [{}, { [INTERNAL_HEADER]: "wrong" }, { [INTERNAL_HEADER]: "s3cret-value-for-tes" }]) {
    const res = await app.inject({ method: "POST", url: "/internal/jobs/trial-reminders/run-now", headers });
    assert.equal(res.statusCode, 401, JSON.stringify(headers));
    assert.equal(res.json().error, "internal_secret_required");
  }
  // An unknown job with a bad secret is still 401 (no job-name oracle).
  const unknown = await app.inject({ method: "POST", url: "/internal/jobs/nope/run-now", headers: { [INTERNAL_HEADER]: "wrong" } });
  assert.equal(unknown.statusCode, 401);
  assert.deepEqual(calls, []);
  await app.close();
});

test("configured secret: the right header runs the job once and reports what the tick did", async () => {
  process.env.AIVO_INTERNAL_SECRET = "s3cret-value-for-test";
  const { app, calls } = harness();
  const ok = await app.inject({ method: "POST", url: "/internal/jobs/trial-reminders/run-now", headers: { [INTERNAL_HEADER]: "s3cret-value-for-test" } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().ran, true);
  assert.deepEqual(calls, ["trial-reminders"]);
  const unknown = await app.inject({ method: "POST", url: "/internal/jobs/nope/run-now", headers: { [INTERNAL_HEADER]: "s3cret-value-for-test" } });
  assert.equal(unknown.statusCode, 404);
  await app.close();
});

test("internalSecretMatches is exact and rejects non-strings", () => {
  assert.equal(internalSecretMatches("abc", "abc"), true);
  assert.equal(internalSecretMatches("abcd", "abc"), false);
  assert.equal(internalSecretMatches("", "abc"), false);
  assert.equal(internalSecretMatches(["abc"], "abc"), false);
  assert.equal(internalSecretMatches(undefined, "abc"), false);
});
