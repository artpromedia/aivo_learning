import { test, expect } from "@playwright/test";

/**
 * C11 — marketing-collector receipt + aggregation evidence against a DEPLOYED
 * environment (the "one deployed synthetic event receipt plus aggregation
 * evidence" row of the public-analytics boundary slice).
 *
 * Everything the boundary itself promises is proven hermetically in apps/web
 * (src/lib/marketing/__tests__/event-schema.test.ts, src/app/api/marketing/
 * collect/__tests__/route.test.ts, …). What those suites cannot show is that
 * a RUNNING build accepts a catalogued event and aggregates it. This spec
 * produces exactly that evidence, black-box and read-only apart from the
 * synthetic events it posts, so it is safe against any long-lived deployment:
 *
 *   1. receipt      — POST /api/marketing/collect with the smallest catalogued
 *                     event ({ name: "trust_document_requested", document:
 *                     "dpa" }, the trust-resource carve-out the slice fixed)
 *                     → 200 { ok: true, received: true }, cache-control: no-store.
 *   2. aggregation  — GET /api/health → data.marketingCollector
 *                     .acceptedByEvent.trust_document_requested >= 1, bound to
 *                     the exact deployed commit (data.sha === E2E_EXPECT_SHA).
 *   3. rejection    — an invalid enum value carrying a sentinel is refused with
 *                     the constant reason code only: 400, body says
 *                     `Event rejected: invalid_enum`, and NEITHER the response
 *                     NOR the health counters contain the sentinel.
 *
 * Multi-replica note: the counters are in-process and per replica (they reset
 * on restart and are never merged), so a POST and the following GET may land
 * on different pods behind the load balancer. The aggregation step therefore
 * re-reads /api/health up to HEALTH_READ_ATTEMPTS times (E2E_HEALTH_READ_
 * ATTEMPTS, default 6) until a replica that has counted the event answers;
 * raise it for deployments with more replicas than that. The assertion is
 * ">= 1" (not "exactly baseline + 1") for the same reason.
 *
 * Operator read (not asserted here): the stdout line
 *   {"msg":"marketing_event","event":{"name":"trust_document_requested","document":"dpa",…}}
 * is written by logEvent on the replica that took the POST. A black-box spec
 * cannot see pod stdout; an operator reads it from that replica's container
 * logs when this spec passes — see docs/privacy/marketing-analytics-collector.md
 * ("Operational evidence").
 *
 * Self-skips without E2E_BASE_URL exactly like exact-sha-journeys.spec.ts;
 * E2E_REQUIRE_STAGING_CREDS=1 turns that skip into a hard failure
 * (deploy-staging.yml certification mode), so the staging lane can never
 * stamp a build that did not exercise the collector.
 */

const BASE = process.env.E2E_BASE_URL;
const EXPECT_SHA = process.env.E2E_EXPECT_SHA;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const HEALTH_READ_ATTEMPTS = Math.max(1, Number(process.env.E2E_HEALTH_READ_ATTEMPTS ?? 6) || 6);

/** Fail closed in certification mode; skip only in ad-hoc local runs. */
function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

/** The synthetic event: the smallest catalogued payload, no attribution, no ts. */
const SYNTHETIC_EVENT = { name: "trust_document_requested", document: "dpa" } as const;
/**
 * Sentinel for the negative probe. Its presence anywhere in a response or a
 * counter label would prove client content leaking past the boundary.
 */
const SENTINEL = "SENTINEL_c11_staging";
const NEGATIVE_EVENT = { name: "plan_selected", plan: `${SENTINEL}_x` } as const;

const JSON_HEADERS = { "content-type": "application/json" };

type HealthBody = {
  status: string;
  data?: {
    status?: string;
    db?: string;
    sha?: string | null;
    marketingCollector?: {
      accepted?: number;
      rejected?: number;
      acceptedByEvent?: Record<string, number>;
      rejectedByReason?: Record<string, number>;
    };
  };
};

type ErrorBody = { status: string; error?: { code?: string; message?: string; ref?: string } };

test.describe("marketing collector: deployed receipt + aggregation", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test("receipt: a catalogued synthetic event is accepted by the running build", async ({ request }) => {
    const res = await request.post("/api/marketing/collect", {
      data: SYNTHETIC_EVENT,
      headers: JSON_HEADERS,
    });
    expect(res.status(), "collector must accept the catalogued trust-document event").toBe(200);
    expect(res.headers()["cache-control"], "receipt must not be cacheable").toBe("no-store");
    const body = (await res.json()) as unknown;
    expect(body, "receipt body is the exact { ok, received } shape").toEqual({ ok: true, received: true });
  });

  test("aggregation: /api/health counts the accepted event on the exact deployed commit", async ({
    request,
  }) => {
    // Post our own event so this step is self-contained (a retry of this test
    // alone must not depend on the receipt test having just run).
    const post = await request.post("/api/marketing/collect", {
      data: SYNTHETIC_EVENT,
      headers: JSON_HEADERS,
    });
    expect(post.status()).toBe(200);

    // Same certification rule as exact-sha-journeys.spec.ts: in certification
    // mode the commit binding is mandatory, otherwise "aggregation observed on
    // staging" would not be "aggregation observed on THIS commit".
    if (REQUIRE_FULL_MATRIX) {
      expect(
        EXPECT_SHA,
        "E2E_EXPECT_SHA must be set in certification mode — without it nothing binds the run to a commit",
      ).toBeTruthy();
    }

    let counted: number | undefined;
    let lastBody: HealthBody | undefined;
    for (let attempt = 1; attempt <= HEALTH_READ_ATTEMPTS; attempt += 1) {
      const res = await request.get("/api/health");
      expect(res.status(), "deployment must be healthy").toBe(200);
      const body = (await res.json()) as HealthBody;
      expect(body.status).toBe("success");
      if (EXPECT_SHA) {
        expect(
          body.data?.sha,
          "/api/health sha must equal the deployed commit (image built with GIT_COMMIT)",
        ).toBe(EXPECT_SHA);
      }
      lastBody = body;
      const n = body.data?.marketingCollector?.acceptedByEvent?.trust_document_requested;
      if (typeof n === "number" && n >= 1) {
        counted = n;
        break;
      }
    }
    expect(
      lastBody?.data?.marketingCollector,
      "/api/health must expose the bounded marketingCollector counters",
    ).toBeDefined();
    expect(
      counted,
      `no replica reported acceptedByEvent.trust_document_requested >= 1 within ${HEALTH_READ_ATTEMPTS} ` +
        "health reads — raise E2E_HEALTH_READ_ATTEMPTS if the deployment has more replicas, otherwise " +
        "the deployed build is not aggregating accepted events",
    ).toBeGreaterThanOrEqual(1);
    // Aggregation keys are drawn only from schema event names and constant
    // reason codes; every accepted key must be a plain identifier.
    for (const key of Object.keys(lastBody?.data?.marketingCollector?.acceptedByEvent ?? {})) {
      expect(key).toMatch(/^[a-z_]+$/);
    }
  });

  test("rejection: an invalid enum is refused with a constant reason and no echo of the value", async ({
    request,
  }) => {
    const res = await request.post("/api/marketing/collect", {
      data: NEGATIVE_EVENT,
      headers: JSON_HEADERS,
    });
    expect(res.status(), "an uncatalogued plan value must be rejected, not stored").toBe(400);
    const text = await res.text();
    expect(text, "the response must never echo client content").not.toContain(SENTINEL);
    const body = JSON.parse(text) as ErrorBody;
    expect(body.status).toBe("error");
    expect(body.error?.code).toBe("EVENT_REJECTED");
    expect(body.error?.message).toBe("Event rejected: invalid_enum");

    // The rejection is counted under its constant reason code only, and the
    // sentinel never becomes a counter label on any replica we can reach.
    for (let attempt = 1; attempt <= HEALTH_READ_ATTEMPTS; attempt += 1) {
      const health = await request.get("/api/health");
      expect(health.status()).toBe(200);
      const raw = await health.text();
      expect(raw, "health counters must never carry client content").not.toContain(SENTINEL);
      const parsed = JSON.parse(raw) as HealthBody;
      const n = parsed.data?.marketingCollector?.rejectedByReason?.invalid_enum;
      if (typeof n === "number" && n >= 1) return;
    }
    throw new Error(
      `no replica reported rejectedByReason.invalid_enum >= 1 within ${HEALTH_READ_ATTEMPTS} health reads — ` +
        "raise E2E_HEALTH_READ_ATTEMPTS for larger deployments, otherwise rejections are not being counted",
    );
  });
});
