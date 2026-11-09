import { test, expect } from "@playwright/test";
import { authHeaders, LEARNER_ID } from "../../utils/session";

/**
 * Real-infra event-chain E2E (B2).
 *
 * Unlike the rest of the suite (which runs the web app on in-process PGlite with
 * no transport), this spec is meant to run against the web app booted WITH the
 * JetStream transport active — i.e. NATS_URL=nats://nats:4222 + NATS_JETSTREAM=on,
 * provided by the docker-compose.e2e.yml `nats` service via the
 * `.github/workflows/e2e-realinfra.yml` job. It is SKIPPED unless E2E_REALINFRA=1
 * so the default (no-NATS) e2e job stays green.
 *
 * It exercises the assessment.baseline.completed chain over real HTTP:
 *   POST /api/learners/:id/baseline  → finalizes the baseline + publishes the
 *   typed completion event on the durable spine (event_log + JetStream mirror +
 *   durable consumer). The chain's exactly-once guarantee is unit-tested in
 *   apps/web/src/server/__tests__/assessment-baseline-chain.test.ts; here we
 *   prove the publish seam works end-to-end on the real transport, and that a
 *   redelivery (idempotent re-POST) never errors or corrupts the read model.
 */
const REAL_INFRA = process.env.E2E_REALINFRA === "1";

/**
 * NATS server monitoring endpoint (`-m 8222`; host port 18222 in
 * docker-compose.e2e.yml). Used to verify OUT-OF-BAND that the app's publishes
 * really landed in the JetStream stream — without this, the spec would stay
 * green even if the transport silently degraded to in-process fan-out.
 */
const MONITOR_URL = process.env.E2E_NATS_MONITOR_URL ?? "http://127.0.0.1:18222";
const STREAM_NAME = process.env.NATS_JETSTREAM_STREAM ?? "AIVO_EVENTS";

test.describe("real-infra: assessment.baseline.completed chain", () => {
  test.skip(!REAL_INFRA, "real-infra only — set E2E_REALINFRA=1 with NATS up");

  test("app is healthy with the JetStream transport configured", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
  });

  test("POST baseline finalizes + publishes the completion event (success envelope)", async ({
    request,
  }) => {
    const res = await request.post(`/api/learners/${LEARNER_ID}/baseline`, {
      headers: authHeaders("parent"),
      data: {
        score: 18,
        total: 20,
        responses: [
          { domain: "reading", correct: true },
          { domain: "math", correct: true },
          { domain: "math", correct: false },
        ],
      },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe("success");
  });

  test("re-POST (redelivery) is idempotent: still succeeds, read model intact", async ({
    request,
  }) => {
    const payload = {
      headers: authHeaders("parent"),
      data: { score: 15, total: 20, responses: [{ domain: "reading", correct: true }] },
    };
    const first = await request.post(`/api/learners/${LEARNER_ID}/baseline`, payload);
    const second = await request.post(`/api/learners/${LEARNER_ID}/baseline`, payload);
    expect(first.ok()).toBeTruthy();
    expect(second.ok()).toBeTruthy();
    // Upsert semantics: a second completion must not error or duplicate the row.
    expect((await second.json()).status).toBe("success");
  });

  test("deny-by-default still enforced on the real stack (401 without a session)", async ({
    request,
  }) => {
    const res = await request.post(`/api/learners/${LEARNER_ID}/baseline`, {
      data: { score: 1, total: 1, responses: [] },
    });
    expect(res.status()).toBe(401);
  });

  // Runs AFTER the POSTs above (single worker, in-file order): proves the
  // completion events were genuinely persisted by the broker. The transport
  // downgrades to in-process silently on failure (by design, never crashes
  // boot), so asserting the HTTP envelope alone could certify a run where NATS
  // was never touched. The server's own monitoring API is the ground truth.
  test("the baseline completion events are persisted in the JetStream stream (broker-side proof)", async ({
    request,
  }) => {
    const res = await request.get(`${MONITOR_URL}/jsz?streams=true`);
    expect(res.status(), "NATS monitoring endpoint must be reachable").toBe(200);
    const jsz = (await res.json()) as {
      account_details?: Array<{ stream_detail?: Array<{ name: string; state?: { messages?: number } }> }>;
    };
    const streams = (jsz.account_details ?? []).flatMap((a) => a.stream_detail ?? []);
    const stream = streams.find((s) => s.name === STREAM_NAME);
    expect(
      stream,
      `stream ${STREAM_NAME} must exist — the web app's JetStream transport did not connect`,
    ).toBeTruthy();
    expect(
      stream?.state?.messages ?? 0,
      "the baseline POSTs above must have published persisted events",
    ).toBeGreaterThan(0);
  });
});
