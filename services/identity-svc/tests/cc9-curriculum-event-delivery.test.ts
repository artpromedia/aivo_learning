/**
 * CC9 (lesson-journey audit S4): a district publish enqueues each curriculum
 * assignment event twice, for brain-svc's pacing worker and for learning-svc's
 * reserve, and identity-svc's own outbox drain delivers both. Without a
 * `learning-svc` route here, the twin row fell through to the comms handlers
 * and dead-lettered as "no handler", so a district change never withdrew the
 * stored lessons it made wrong.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const ENV_KEYS = ["LEARNING_SVC_URL", "BRAIN_SVC_URL", "INTERNAL_SERVICE_TOKEN"] as const;

async function withEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>, fn: () => Promise<void>) {
  const prev = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) {
    const v = values[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const k of ENV_KEYS) {
      const v = prev[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

function curriculumRow(audience: "learning-svc" | "brain-svc") {
  const payload = {
    assignmentId: "44444444-4444-4444-8444-444444444444",
    curriculumVersionId: "55555555-5555-4555-8555-555555555555",
    tenantId: "33333333-3333-4333-8333-333333333333",
    scopeType: "DISTRICT",
    scopeId: "66666666-6666-4666-8666-666666666666",
    subject: "math",
    gradeLevel: "5",
    effectiveFrom: "2026-12-07",
    effectiveTo: null,
    authorityLevel: "district",
  };
  const brainKey = `curriculum-assignment-live|${payload.assignmentId}`;
  return {
    id: `o-${audience}`,
    tenantId: payload.tenantId,
    learnerId: null,
    eventType: "curriculum.assignment.published",
    payload,
    audience,
    targetPath:
      audience === "learning-svc" ? "/api/learning/internal/curriculum-event" : "/api/brain/pacing/internal/curriculum-event",
    correlationId: null,
    causationId: null,
    idempotencyKey: audience === "learning-svc" ? `learning|${brainKey}` : brainKey,
    attempts: 0,
  };
}

async function makeDeliver(status: () => number) {
  const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
  const calls: Array<{ url: string; body: any; headers: Record<string, string> }> = [];
  const fetchImpl = (async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
    return new Response(JSON.stringify({ status: "applied" }), { status: status() });
  }) as typeof fetch;
  const deliver = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    internalKey: "k",
    fetchImpl,
    log: { warn: () => undefined },
  });
  return { deliver, calls };
}

test("a learning-svc curriculum row is posted to learning-svc with the service headers and the event envelope", async () => {
  await withEnv(
    { LEARNING_SVC_URL: "http://learning.test/", BRAIN_SVC_URL: "http://brain.test", INTERNAL_SERVICE_TOKEN: "cc9-token" },
    async () => {
      const { deliver, calls } = await makeDeliver(() => 200);
      const row = curriculumRow("learning-svc");
      assert.deepEqual(await deliver(row as any), { ok: true });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, "http://learning.test/api/learning/internal/curriculum-event");
      assert.deepEqual(calls[0].body, { eventType: row.eventType, payload: row.payload });
      assert.equal(calls[0].headers["x-service-token"], "cc9-token");
      assert.equal(calls[0].headers["x-internal-service"], "identity-svc");
      assert.equal(calls[0].headers["x-idempotency-key"], row.idempotencyKey);
    },
  );
});

test("the brain-svc twin still goes to brain-svc, not learning-svc", async () => {
  await withEnv(
    { LEARNING_SVC_URL: "http://learning.test", BRAIN_SVC_URL: "http://brain.test", INTERNAL_SERVICE_TOKEN: "cc9-token" },
    async () => {
      const { deliver, calls } = await makeDeliver(() => 200);
      assert.deepEqual(await deliver(curriculumRow("brain-svc") as any), { ok: true });
      assert.equal(calls[0].url, "http://brain.test/api/brain/pacing/internal/curriculum-event");
    },
  );
});

test("an unset LEARNING_SVC_URL is a retryable skip, not a dead letter", async () => {
  await withEnv({ BRAIN_SVC_URL: "http://brain.test", INTERNAL_SERVICE_TOKEN: "cc9-token" }, async () => {
    const { deliver, calls } = await makeDeliver(() => 200);
    assert.deepEqual(await deliver(curriculumRow("learning-svc") as any), {
      ok: false,
      error: "learning_svc_url_unset",
      retryable: true,
    });
    assert.equal(calls.length, 0);
  });
});

test("learning-svc 503 retries; 400 invalid_event dead-letters", async () => {
  await withEnv({ LEARNING_SVC_URL: "http://learning.test", INTERNAL_SERVICE_TOKEN: "cc9-token" }, async () => {
    let status = 503;
    const { deliver } = await makeDeliver(() => status);
    const busy = await deliver(curriculumRow("learning-svc") as any);
    assert.equal(busy.ok, false);
    assert.equal((busy as any).retryable, true);
    assert.equal((busy as any).error, "learning-svc answered 503");

    status = 400;
    const invalid = await deliver(curriculumRow("learning-svc") as any);
    assert.equal(invalid.ok, false);
    assert.equal((invalid as any).retryable, false);
  });
});
