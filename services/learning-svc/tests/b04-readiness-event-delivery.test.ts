/**
 * B04 — the learning-svc outbox deliverer routes the comms-svc audience:
 * lesson.readiness_available rows POST to COMMS_SVC_URL with the
 * x-internal-key envelope comms-svc's internal routes verify (the same wire
 * contract assessment-svc's baseline-readiness producer uses). Missing
 * configuration retries (never dead-letters a notification permanently for
 * an env gap); an HTTP failure retries; 2xx retires the row.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { deliverLearningOutboxRow } from "../src/services/mastery-signal-emitter.js";

const realFetch = globalThis.fetch;
const ENV = ["COMMS_SVC_URL", "INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN"] as const;
const was: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV) {
    was[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of ENV) {
    if (was[k] === undefined) delete process.env[k];
    else process.env[k] = was[k];
  }
});

const ROW = {
  id: "row-1",
  tenantId: "t-1",
  learnerId: "l-1",
  eventType: "lesson.readiness_available",
  payload: { learnerId: "l-1", tutorSlug: "sage", objectiveId: null, grade: "4", locale: "en", readinessEtag: "abc" },
  audience: "comms-svc",
  targetPath: "/api/comms/internal/lesson-readiness-event",
  correlationId: null,
  causationId: null,
  idempotencyKey: "lesson-readiness:prep-1:ready",
  attempts: 0,
};

test("delivers to comms-svc with the x-internal-key envelope", async () => {
  process.env.COMMS_SVC_URL = "http://comms.test";
  process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
  let captured: { url: string; headers: Record<string, string>; body: any } | null = null;
  globalThis.fetch = (async (url: any, init: any) => {
    captured = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;
  const result = await deliverLearningOutboxRow(ROW as never);
  assert.deepEqual(result, { ok: true });
  assert.equal(captured!.url, "http://comms.test/api/comms/internal/lesson-readiness-event");
  assert.equal(captured!.headers["x-internal-key"], "test-internal-key");
  assert.equal(captured!.body.eventType, "lesson.readiness_available");
  assert.equal(captured!.body.idempotencyKey, ROW.idempotencyKey);
  assert.deepEqual(captured!.body.payload, ROW.payload);
});

test("missing COMMS_SVC_URL / key retries; HTTP failure retries", async () => {
  const noUrl = await deliverLearningOutboxRow(ROW as never);
  assert.deepEqual(noUrl, { ok: false, error: "comms_svc_url_unset", retryable: true });

  process.env.COMMS_SVC_URL = "http://comms.test";
  const noKey = await deliverLearningOutboxRow(ROW as never);
  assert.deepEqual(noKey, { ok: false, error: "internal_service_key_unset", retryable: true });

  process.env.INTERNAL_SERVICE_TOKEN = "token-name-also-accepted";
  globalThis.fetch = (async () => new Response("boom", { status: 503 })) as typeof fetch;
  const http = await deliverLearningOutboxRow(ROW as never);
  assert.deepEqual(http, { ok: false, error: "comms_http_503", retryable: true });
});
