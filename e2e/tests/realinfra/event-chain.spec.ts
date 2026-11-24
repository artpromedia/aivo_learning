import { test, expect } from "@playwright/test";
import { authHeaders, LEARNER_ID } from "../../utils/session";
import {
  startBaselineStack,
  seedTenant,
  seedUser,
  seedLearner,
  seedPremiumPlan,
  type BaselineStack,
} from "../../utils/baseline-stack/client";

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
 * It exercises the assessment.baseline.completed chain from where a baseline
 * really completes. The web BFF's client-scored POST /api/learners/:id/baseline
 * is retired (410 BASELINE_ROUTE_RETIRED); the event now comes from
 * assessment-svc's SERVER-SCORED finalize:
 *
 *   assessment-svc (real app, utils/baseline-stack, real Postgres)
 *     POST /api/baseline/:id/start → /respond … → /finalize
 *       └─ the finalize transaction enqueues ONE outbox row
 *          (audience jetstream:aivo.events.assessment.baseline.completed)
 *     outbox drain (the real deliverer) → JetStream publish + PubAck
 *   NATS JetStream stream AIVO_EVENTS (subjects aivo.events.>)
 *   apps/web (Playwright webServer, JetStream transport)
 *     durable consumer aivo-web_aivo_events_assessment_baseline_completed
 *       └─ bridges the event into its durable subscribers
 *          (assessment-baseline-readiness, iep-readiness-on-baseline,
 *          iep-reco-on-rebaseline) and acks it.
 *
 * Proven over real HTTP and the broker's own monitoring API: exactly one
 * persisted completion per finalized baseline (a retried finalize adds none),
 * the event persisted in the stream, and the web spine's durable consumer
 * delivered and acked it. The consumers' exactly-once effects are unit-tested
 * in apps/web/src/server/__tests__/assessment-baseline-chain.test.ts and the
 * producer in services/assessment-svc/test/baseline-completed-event.test.ts.
 */
const REAL_INFRA = process.env.E2E_REALINFRA === "1";

/**
 * NATS server monitoring endpoint (`-m 8222`; host port 18222 in
 * docker-compose.e2e.yml). Used to verify OUT-OF-BAND that the publishes
 * really landed in the JetStream stream and reached the web's durable
 * consumer — without this, the spec would stay green even if the transport
 * silently degraded to in-process fan-out.
 */
const MONITOR_URL = process.env.E2E_NATS_MONITOR_URL ?? "http://127.0.0.1:18222";
const STREAM_NAME = process.env.NATS_JETSTREAM_STREAM ?? "AIVO_EVENTS";
const SUBJECT = "aivo.events.assessment.baseline.completed";
/** apps/web/src/server/events/transport.ts jetStreamDurableName(prefix, SUBJECT). */
const WEB_CONSUMER = `${process.env.NATS_JETSTREAM_DURABLE_PREFIX ?? "aivo-web"}_aivo_events_assessment_baseline_completed`;

interface SeqPair {
  consumer_seq?: number;
  stream_seq?: number;
}
interface ConsumerDetail {
  name: string;
  delivered?: SeqPair;
  ack_floor?: SeqPair;
  num_ack_pending?: number;
  num_pending?: number;
}
interface StreamDetail {
  name: string;
  state?: { messages?: number; last_seq?: number };
  consumer_detail?: ConsumerDetail[];
}

let stack: BaselineStack;
let learnerId = "";
let parentToken = "";
let sessionId = "";
let idempotencyKey = "";
/** The stream's last sequence before the completion was drained. */
let lastSeqBefore = 0;

async function http(
  method: string,
  url: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: any }> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty/non-JSON body */
  }
  return { status: res.status, json };
}

async function streamDetail(request: import("@playwright/test").APIRequestContext): Promise<StreamDetail | undefined> {
  const res = await request.get(`${MONITOR_URL}/jsz?streams=true&consumers=true`);
  expect(res.status(), "NATS monitoring endpoint must be reachable").toBe(200);
  const jsz = (await res.json()) as { account_details?: Array<{ stream_detail?: StreamDetail[] }> };
  return (jsz.account_details ?? []).flatMap((a) => a.stream_detail ?? []).find((s) => s.name === STREAM_NAME);
}

const completionRows = () =>
  stack.sql<{ id: string; status: string; idempotency_key: string; payload: any }>(
    `SELECT id, status, idempotency_key, payload FROM adaptive_event_outbox
      WHERE event_type = 'assessment.baseline.completed' AND aggregate_id = $1`,
    [sessionId],
  );

test.describe("real-infra: assessment.baseline.completed chain", () => {
  test.skip(!REAL_INFRA, "real-infra only — set E2E_REALINFRA=1 with NATS up");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    test.setTimeout(360_000); // first boot migrates the shared database
    const natsUrl = process.env.NATS_URL;
    expect(natsUrl, "NATS_URL must point at the JetStream NATS").toBeTruthy();
    // Only what the completion path needs: no Python brain-svc.
    stack = await startBaselineStack({ natsUrl, brain: false });
  });

  test.afterAll(async () => {
    await stack?.stop();
  });

  test("app is healthy with the JetStream transport configured", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
  });

  test("the retired client-scored route stays retired on the real stack", async ({ request }) => {
    const res = await request.post(`/api/learners/${LEARNER_ID}/baseline`, {
      headers: authHeaders("parent"),
      data: { score: 18, total: 20, responses: [] },
    });
    expect(res.status()).toBe(410);
    expect(JSON.stringify(await res.json())).toContain("BASELINE_ROUTE_RETIRED");
    // Deny-by-default still enforced (401 without a session).
    const anonymous = await request.post(`/api/learners/${LEARNER_ID}/baseline`, {
      data: { score: 1, total: 1, responses: [] },
    });
    expect(anonymous.status()).toBe(401);
  });

  test("a server-scored finalize persists exactly one completion event; a retry adds none", async () => {
    test.setTimeout(240_000);
    const tenantId = await seedTenant(stack, "event-chain-e2e");
    const parent = await seedUser(stack, tenantId, "PARENT", "Event Chain Parent");
    learnerId = await seedLearner(stack, tenantId, parent.id, "Event Chain Learner", "3");
    await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
    await stack.sql(
      `INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
       VALUES ($1, $2, 'learner', 'child_data_collection', true, $3, 'parent', 'in_app_attestation')`,
      [tenantId, learnerId, parent.id],
    );
    parentToken = await stack.signJwt({ sub: parent.id, role: "PARENT", tenantId, email: parent.email });
    const intake = await http("POST", `${stack.assessmentUrl}/api/assessments/parent`, {
      token: parentToken,
      body: { learnerId, communicationMode: "verbal", deviceInteraction: "independent", responseMethod: "touch_select" },
    });
    expect(intake.status, JSON.stringify(intake.json)).toBe(200);

    // The real start → respond loop → finalize.
    const start = await http("POST", `${stack.assessmentUrl}/api/baseline/${learnerId}/start`, {
      token: parentToken,
      body: {},
    });
    expect(start.status, JSON.stringify(start.json)).toBe(200);
    sessionId = start.json.sessionId;
    let item = start.json.item;
    let done = start.json.done as boolean;
    let guard = 0;
    while (!done && item && guard++ < 300) {
      const r = await http("POST", `${stack.assessmentUrl}/api/baseline/${learnerId}/respond`, {
        token: parentToken,
        body: {
          sessionId,
          servedActivityId: item.servedActivityId,
          ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
          response: item.choices?.[0]?.id ?? "0",
          responseTimeMs: 900,
          supported: item.support != null,
        },
      });
      expect(r.status, JSON.stringify(r.json)).toBe(200);
      item = r.json.item;
      done = r.json.done;
    }
    expect(guard).toBeGreaterThan(0);
    expect(await completionRows(), "nothing is announced before the finalize").toEqual([]);

    const finalize = await http("POST", `${stack.assessmentUrl}/api/baseline/${learnerId}/finalize`, {
      token: parentToken,
      body: { sessionId },
    });
    expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);
    const rows = await completionRows();
    expect(rows).toHaveLength(1);
    idempotencyKey = rows[0].idempotency_key;
    expect(rows[0].payload).toMatchObject({ learnerId, baselineId: sessionId });
    for (const field of ["score", "total", "domainScores", "functioningLevel"]) {
      expect(rows[0].payload, `payload carries ${field} for the web consumers`).toHaveProperty(field);
    }

    // Redelivery of the completion request: idempotent, nothing new persisted.
    const again = await http("POST", `${stack.assessmentUrl}/api/baseline/${learnerId}/finalize`, {
      token: parentToken,
      body: { sessionId },
    });
    expect(again.status, JSON.stringify(again.json)).toBe(200);
    expect(again.json.alreadyFinalized).toBe(true);
    expect(await completionRows()).toHaveLength(1);

    // Deny-by-default on the real completion path.
    const anonymous = await http("POST", `${stack.assessmentUrl}/api/baseline/${learnerId}/finalize`, {
      body: { sessionId },
    });
    expect(anonymous.status).toBe(401);
  });

  // The transport downgrades to in-process silently on failure (by design,
  // never crashes boot), so asserting HTTP envelopes alone could certify a run
  // where NATS was never touched. The broker's own monitoring API is the
  // ground truth for both "persisted" and "consumed".
  test("the outbox drain persists the completion in the JetStream stream (broker-side proof)", async ({ request }) => {
    const before = await streamDetail(request);
    expect(
      before,
      `stream ${STREAM_NAME} must exist — the web app's JetStream transport did not connect`,
    ).toBeTruthy();
    lastSeqBefore = before?.state?.last_seq ?? 0;

    // Drain to dry (bounded): a delivered row was PubAcked by the stream.
    for (let pass = 0; pass < 10; pass++) {
      const stats = await stack.drainAssessmentOutbox();
      const [row] = await completionRows();
      if (row?.status === "delivered" || stats.claimed === 0) break;
    }
    const [row] = await completionRows();
    expect(row.status, "the completion row was acknowledged by the stream").toBe("delivered");

    const after = await streamDetail(request);
    expect(after?.state?.last_seq ?? 0, "the completion must have been persisted in the stream").toBeGreaterThan(
      lastSeqBefore,
    );
    expect(after?.state?.messages ?? 0).toBeGreaterThan(0);
  });

  test("the web spine's durable consumer receives and acks the completion (consumed downstream)", async ({
    request,
  }) => {
    let consumer: ConsumerDetail | undefined;
    await expect
      .poll(
        async () => {
          consumer = (await streamDetail(request))?.consumer_detail?.find((c) => c.name === WEB_CONSUMER);
          return (consumer?.ack_floor?.stream_seq ?? 0) > lastSeqBefore && (consumer?.num_ack_pending ?? 1) === 0;
        },
        {
          message: `the web consumer ${WEB_CONSUMER} must deliver and ack the completion published after stream seq ${lastSeqBefore}`,
          timeout: 60_000,
        },
      )
      .toBe(true);
    expect(consumer?.delivered?.stream_seq ?? 0).toBeGreaterThan(lastSeqBefore);
    expect(consumer?.num_pending ?? 0, "nothing on the subject is left undelivered").toBe(0);
    expect(idempotencyKey).toBe(`assessment_baseline_completed:${sessionId}`);
  });
});
