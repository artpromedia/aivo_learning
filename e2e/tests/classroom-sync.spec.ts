/**
 * Classroom Sync (ADR 0016) — cross-service wiring + security invariants
 * (web BFF → integration-svc classroom-sync surface).
 *
 * The deep lifecycle journeys (connect → discover → map → sync → review →
 * learner feed → companion) are exercised at the API layer against mocked
 * provider HTTP in the service suites:
 *   services/integration-svc/src/__tests__/instructional-*.test.ts
 *   (adapters, capability truth, matching, focus bands),
 *   classroom-sync-routes.test.ts (role matrix + flag gating),
 *   services/family-svc/test/curriculum-hub-states.test.ts (truth states),
 * because a real Google OAuth grant cannot exist in a hermetic browser run.
 * This browser-stack spec asserts the cross-service contract: every
 * classroom-sync endpoint is reachable ONLY through authenticated BFF
 * paths, never publicly; the provider catalog never advertises write-back;
 * and degraded states stay honest (409 feature_disabled / 503
 * SERVICE_UNCONFIGURED are acceptable hermetic outcomes, silent 200s with
 * fabricated data are not).
 */
import { test, expect } from "@playwright/test";

const LEARNER = "liam";
const CONNECTION = "00000000-0000-0000-0000-000000000001";
const PROVIDERS = `/api/bff/integrations/api/classroom-sync/providers`;
const CAPABILITIES = `/api/bff/integrations/api/classroom-sync/connections/${CONNECTION}/capabilities`;
const COURSES = `/api/bff/integrations/api/classroom-sync/connections/${CONNECTION}/courses`;
const SYNC = `/api/bff/integrations/api/classroom-sync/connections/${CONNECTION}/sync`;
const POLICY = `/api/bff/integrations/api/classroom-sync/connections/${CONNECTION}/policy`;
const DATA_DELETE = `/api/bff/integrations/api/classroom-sync/connections/${CONNECTION}/data`;
const TEACHER_ITEMS = `/api/bff/integrations/api/classroom-sync/teacher/items`;
const LEARNER_FEED = `/api/bff/integrations/api/classroom-sync/learner/${LEARNER}/classwork`;
const PARENT_VIEW = `/api/bff/integrations/api/classroom-sync/parent/learners/${LEARNER}/classwork`;
const PUSH = `/api/bff/integrations/api/classroom-sync/notifications/google`;

// 401/403 prove backend authn; 404 proves the BFF rejected an unmapped
// service path; 409 is the feature_disabled envelope (flag off in this
// environment); 502/503 are the honest unconfigured-backend short-circuits.
const DENIED = [401, 403, 404, 409, 502, 503];

test.describe("Classroom Sync — security invariants", () => {
  for (const [name, path] of [
    ["capability read", CAPABILITIES],
    ["course listing", COURSES],
    ["teacher inbox", TEACHER_ITEMS],
    ["learner feed", LEARNER_FEED],
    ["parent view", PARENT_VIEW],
  ] as const) {
    test(`${name} is never publicly accessible`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).not.toBe(200);
      expect(DENIED).toContain(res.status());
    });
  }

  test("sync trigger is never publicly accessible", async ({ request }) => {
    const res = await request.post(SYNC, { data: { domain: "instructional.full" } });
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("policy update is never publicly accessible", async ({ request }) => {
    const res = await request.put(POLICY, { data: { syncMode: "classwork" } });
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("imported-data deletion is never publicly accessible", async ({ request }) => {
    const res = await request.delete(DATA_DELETE);
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("Pub/Sub push refuses unauthenticated envelopes", async ({ request }) => {
    const res = await request.post(PUSH, {
      data: { message: { messageId: "e2e-fake", data: "" } },
    });
    // Feature off → 204 empty ack (nothing processed); on but unconfigured → 503;
    // configured → 401 without Google's OIDC token. Never a processing 200.
    expect([204, 401, 404, 502, 503]).toContain(res.status());
  });
});

test.describe("Classroom Sync — capability truth", () => {
  test("provider catalog never advertises write-back", async ({ request }) => {
    const res = await request.get(PROVIDERS);
    // The catalog route is intentionally public-read at the service; through
    // the BFF it may still be auth-gated or the backend absent — both are
    // acceptable hermetic outcomes. When it DOES answer, its content must
    // be truthful.
    if (res.status() !== 200) {
      expect(DENIED).toContain(res.status());
      return;
    }
    const body = (await res.json()) as {
      providers: Array<{ id: string; capabilities: Array<{ capability: string; status: string }> }>;
    };
    expect(body.providers.length).toBeGreaterThanOrEqual(3);
    for (const provider of body.providers) {
      for (const cap of provider.capabilities) {
        if (cap.capability === "SUBMISSION_WRITE" || cap.capability === "GRADE_WRITEBACK") {
          expect(cap.status, `${provider.id} must not claim ${cap.capability}`).toBe("NOT_SUPPORTED");
        }
        expect(cap.status, `${provider.id} unconnected catalog must never claim ACTIVE`).not.toBe(
          "ACTIVE",
        );
      }
    }
  });
});
