/**
 * Phase 12 observability — relationship_event_outbox_total{kind,status}.
 *
 * Pins that the Wave-1 relationship→assessment-svc mirroring drain is
 * observable at every decision point:
 *   • mirrorRelationshipLifecycle counts "enqueued" on a fresh outbox row
 *     and "deduped" on an idempotency-key no-op;
 *   • deliverFamilyOutboxRow counts "delivered" on a 2xx and "failed" on
 *     any failed attempt (unroutable audience, missing config, HTTP error);
 *   • unknown kinds bucket as kind="unknown" (bounded cardinality).
 *
 * The metrics registry is process-global and cumulative, so assertions are
 * DELTAS around the action. No database needed: enqueue goes through a fake
 * OutboxDbLike insert chain; delivery stubs global fetch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportMetrics } from "@aivo/observability";
import {
  deliverFamilyOutboxRow,
  mirrorRelationshipLifecycle,
} from "../src/lib/relationship-outbox.js";
import { recordRelationshipOutboxEvent } from "../src/lib/metrics.js";

function metricValue(text: string, kind: string, status: string): number {
  const line = `relationship_event_outbox_total{kind="${kind}",status="${status}"} `;
  for (const l of text.split("\n")) {
    if (l.startsWith(line)) return Number(l.slice(line.length));
  }
  return 0;
}

const delta = (before: string, after: string, kind: string, status: string) =>
  metricValue(after, kind, status) - metricValue(before, kind, status);

/** Fake OutboxDbLike whose insert chain reports `returned` rows. */
function fakeDb(returned: Array<{ id: string }>) {
  return {
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: async () => returned,
        }),
      }),
    }),
    select: () => ({}),
    update: () => ({}),
  } as never;
}

const ROW = {
  id: "row-1",
  tenantId: null,
  learnerId: null,
  eventType: "relationship.revoked",
  payload: { learnerId: "l", relationshipId: "r", role: "teacher", kind: "revoked" },
  audience: "assessment-svc",
  targetPath: "/api/assessments/baseline/internal/relationship-event",
  correlationId: null,
  causationId: null,
  idempotencyKey: "rel:r:revoked:1",
  attempts: 0,
};

const LEARNING_ROW = {
  ...ROW,
  eventType: "curriculum.assignment.published",
  payload: { tenantId: "tenant-1", learnerIds: ["learner-1"], subject: "math" },
  audience: "learning-svc",
  targetPath: "/api/learning/internal/curriculum-event",
  idempotencyKey: "curriculum:published:1",
};

test("mirrorRelationshipLifecycle counts enqueued vs deduped", async () => {
  const args = {
    learnerId: "0d5ffb1e-9f66-4f4c-8f0f-000000000001",
    relationshipId: "0d5ffb1e-9f66-4f4c-8f0f-000000000002",
    role: "teacher" as const,
    userId: null,
    kind: "accepted" as const,
  };
  const before = exportMetrics();
  const fresh = await mirrorRelationshipLifecycle(fakeDb([{ id: "ob-1" }]), args);
  assert.equal(fresh.enqueued, true);
  const dup = await mirrorRelationshipLifecycle(fakeDb([]), args);
  assert.equal(dup.enqueued, false);
  const after = exportMetrics();
  assert.equal(delta(before, after, "accepted", "enqueued"), 1);
  assert.equal(delta(before, after, "accepted", "deduped"), 1);
});

test("delivery failure paths count status=failed with the payload's kind", async () => {
  const before = exportMetrics();

  const unroutable = await deliverFamilyOutboxRow({ ...ROW, audience: "somewhere-else" } as never);
  assert.equal(unroutable.ok, false);

  const savedUrl = process.env.ASSESSMENT_SVC_URL;
  delete process.env.ASSESSMENT_SVC_URL;
  try {
    const noUrl = await deliverFamilyOutboxRow(ROW as never);
    assert.equal(noUrl.ok, false);
  } finally {
    if (savedUrl !== undefined) process.env.ASSESSMENT_SVC_URL = savedUrl;
  }

  const after = exportMetrics();
  assert.equal(delta(before, after, "revoked", "failed"), 2);
  assert.equal(delta(before, after, "revoked", "delivered"), 0);
});

test("2xx delivery counts status=delivered; HTTP failure counts status=failed", async () => {
  const savedUrl = process.env.ASSESSMENT_SVC_URL;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;
  const savedFetch = globalThis.fetch;
  process.env.ASSESSMENT_SVC_URL = "http://assessment.test";
  process.env.INTERNAL_SERVICE_TOKEN = "sekrit";
  try {
    const before = exportMetrics();

    globalThis.fetch = (async () => ({ ok: true, status: 200 })) as never;
    const ok = await deliverFamilyOutboxRow({
      ...ROW,
      payload: { ...ROW.payload, kind: "suspended" },
    } as never);
    assert.deepEqual(ok, { ok: true });

    globalThis.fetch = (async () => ({ ok: false, status: 503 })) as never;
    const bad = await deliverFamilyOutboxRow({
      ...ROW,
      payload: { ...ROW.payload, kind: "suspended" },
    } as never);
    assert.deepEqual(bad, { ok: false, error: "http_503", retryable: true });

    const after = exportMetrics();
    assert.equal(delta(before, after, "suspended", "delivered"), 1);
    assert.equal(delta(before, after, "suspended", "failed"), 1);
  } finally {
    globalThis.fetch = savedFetch;
    if (savedUrl !== undefined) process.env.ASSESSMENT_SVC_URL = savedUrl;
    else delete process.env.ASSESSMENT_SVC_URL;
    if (savedToken !== undefined) process.env.INTERNAL_SERVICE_TOKEN = savedToken;
    else delete process.env.INTERNAL_SERVICE_TOKEN;
  }
});

test("learning-svc delivery uses its curriculum event contract and service auth", async () => {
  const savedUrl = process.env.LEARNING_SVC_URL;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;
  const savedFetch = globalThis.fetch;
  process.env.LEARNING_SVC_URL = "http://learning.test/";
  process.env.INTERNAL_SERVICE_TOKEN = "test-service-token";
  let requestedUrl = "";
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input, init) => {
    requestedUrl = String(input);
    requestInit = init;
    return { ok: true, status: 200 };
  }) as never;
  try {
    const result = await deliverFamilyOutboxRow(LEARNING_ROW as never);
    assert.deepEqual(result, { ok: true });
    assert.equal(requestedUrl, "http://learning.test/api/learning/internal/curriculum-event");
    const headers = new Headers(requestInit?.headers);
    assert.equal(headers.get("x-service-token"), "test-service-token");
    assert.equal(headers.get("x-internal-service"), "family-svc");
    assert.equal(headers.get("x-idempotency-key"), LEARNING_ROW.idempotencyKey);
    assert.equal(headers.get("content-type"), "application/json");
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      eventType: LEARNING_ROW.eventType,
      payload: LEARNING_ROW.payload,
    });
  } finally {
    globalThis.fetch = savedFetch;
    if (savedUrl !== undefined) process.env.LEARNING_SVC_URL = savedUrl;
    else delete process.env.LEARNING_SVC_URL;
    if (savedToken !== undefined) process.env.INTERNAL_SERVICE_TOKEN = savedToken;
    else delete process.env.INTERNAL_SERVICE_TOKEN;
  }
});

test("learning-svc 503 retries and 400 invalid_event dead-letters", async () => {
  const savedUrl = process.env.LEARNING_SVC_URL;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;
  const savedFetch = globalThis.fetch;
  process.env.LEARNING_SVC_URL = "http://learning.test";
  process.env.INTERNAL_SERVICE_TOKEN = "test-service-token";
  try {
    globalThis.fetch = (async () => ({ ok: false, status: 503 })) as never;
    assert.deepEqual(await deliverFamilyOutboxRow(LEARNING_ROW as never), {
      ok: false,
      error: "learning-svc answered 503",
      retryable: true,
    });
    globalThis.fetch = (async () => ({ ok: false, status: 400 })) as never;
    assert.deepEqual(await deliverFamilyOutboxRow(LEARNING_ROW as never), {
      ok: false,
      error: "learning-svc answered 400",
      retryable: false,
    });
  } finally {
    globalThis.fetch = savedFetch;
    if (savedUrl !== undefined) process.env.LEARNING_SVC_URL = savedUrl;
    else delete process.env.LEARNING_SVC_URL;
    if (savedToken !== undefined) process.env.INTERNAL_SERVICE_TOKEN = savedToken;
    else delete process.env.INTERNAL_SERVICE_TOKEN;
  }
});

test("learning-svc without a URL remains retryable", async () => {
  const savedUrl = process.env.LEARNING_SVC_URL;
  delete process.env.LEARNING_SVC_URL;
  try {
    assert.deepEqual(await deliverFamilyOutboxRow(LEARNING_ROW as never), {
      ok: false,
      error: "learning_svc_url_unset",
      retryable: true,
    });
  } finally {
    if (savedUrl !== undefined) process.env.LEARNING_SVC_URL = savedUrl;
  }
});

test("unknown or absent kinds bucket as kind=unknown", async () => {
  const before = exportMetrics();
  recordRelationshipOutboxEvent("definitely_not_a_kind", "failed");
  recordRelationshipOutboxEvent(null, "failed");
  const missingKind = await deliverFamilyOutboxRow({
    ...ROW,
    audience: "somewhere-else",
    payload: { learnerId: "l" },
  } as never);
  assert.equal(missingKind.ok, false);
  const after = exportMetrics();
  assert.equal(delta(before, after, "unknown", "failed"), 3);
});
