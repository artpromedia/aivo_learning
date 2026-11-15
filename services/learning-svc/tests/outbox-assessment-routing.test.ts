/**
 * The learning outbox drain routes audience `assessment-svc` to
 * ASSESSMENT_SVC_URL with service auth and the row payload.
 *
 * Moved here from prek-observation-probe.test.ts when the dormant
 * learning-svc PreK probe producer was removed (O5: no code wrote its
 * binding; tutor-svc's producer is the one that serves PRE_K packs). The
 * drain's assessment-svc route is generic delivery and stays: a row of the
 * old event type, should any exist, is still delivered.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deliverLearningOutboxRow } from "../src/services/mastery-signal-emitter.js";

process.env.NODE_ENV = "test";

const INTAKE_PATH = "/api/assessment/internal/prek-observations";

test("drain: audience assessment-svc routes to ASSESSMENT_SVC_URL with service auth and the row payload", async () => {
  const realFetch = globalThis.fetch;
  const urlBefore = process.env.ASSESSMENT_SVC_URL;
  process.env.ASSESSMENT_SVC_URL = "https://assessment.test.local/";
  const calls: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ recorded: 1 }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const payload = { tenantId: "t", learnerId: "l", source: "first_lesson_probe", sessionRef: "s", observations: [] };
    const result = await deliverLearningOutboxRow({
      id: "row-1",
      tenantId: "11111111-1111-4111-8111-111111111111",
      learnerId: "22222222-2222-4222-8222-222222222222",
      eventType: "learning.prek_probe_observations",
      audience: "assessment-svc",
      targetPath: INTAKE_PATH,
      payload,
      idempotencyKey: "prek-probe:s:skill",
      correlationId: null,
      causationId: null,
    } as any);
    assert.deepEqual(result, { ok: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, `https://assessment.test.local${INTAKE_PATH}`);
    assert.ok(calls[0]!.headers["x-service-token"], "service auth travels with the delivery");
    assert.equal(calls[0]!.headers["x-internal-service"], "learning-svc");
    assert.deepEqual(calls[0]!.body, payload);
  } finally {
    globalThis.fetch = realFetch;
    if (urlBefore === undefined) delete process.env.ASSESSMENT_SVC_URL;
    else process.env.ASSESSMENT_SVC_URL = urlBefore;
  }
});
