/**
 * Phase 5 — generic family-consent gate (`verifyTutorConsent`) and the
 * dev short-circuit shared with Speech Buddy.
 */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { verifyTutorConsent, ConsentError } from "../src/lib/familyConsent.js";

const ORIGINAL_FETCH = globalThis.fetch;

function restoreEnv(snapshot: Record<string, string | undefined>): void {
  for (const [k, v] of Object.entries(snapshot)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

describe("verifyTutorConsent (Phase 5)", () => {
  let envSnapshot: Record<string, string | undefined>;

  beforeEach(() => {
    envSnapshot = {
      TUTOR_DEV_CONSENTS: process.env.TUTOR_DEV_CONSENTS,
      SPEECH_BUDDY_DEV_CONSENTS: process.env.SPEECH_BUDDY_DEV_CONSENTS,
      FAMILY_SVC_URL: process.env.FAMILY_SVC_URL,
    };
    delete process.env.TUTOR_DEV_CONSENTS;
    delete process.env.SPEECH_BUDDY_DEV_CONSENTS;
  });

  afterEach(() => {
    restoreEnv(envSnapshot);
    globalThis.fetch = ORIGINAL_FETCH;
  });

  it("dev short-circuit returns the configured consent id", async () => {
    process.env.TUTOR_DEV_CONSENTS = "tenant1:learner1:dev-consent-id";
    const id = await verifyTutorConsent({
      tenantId: "tenant1",
      learnerId: "learner1",
      tutorKey: "harmony",
    });
    assert.equal(id, "dev-consent-id");
  });

  it("dev short-circuit honours optional tutor-key scope", async () => {
    process.env.TUTOR_DEV_CONSENTS = "tenant1:learner1:dev-consent-id:harmony";
    const ok = await verifyTutorConsent({
      tenantId: "tenant1",
      learnerId: "learner1",
      tutorKey: "harmony",
    });
    assert.equal(ok, "dev-consent-id");
    // Different tutor: dev entry should not match → falls through to fetch.
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response(null, { status: 404 });
    };
    await assert.rejects(
      verifyTutorConsent({
        tenantId: "tenant1",
        learnerId: "learner1",
        tutorKey: "compass",
      }),
      ConsentError,
    );
    assert.ok(fetchCalled, "fetch should be invoked when dev entry doesn't match the tutor");
  });

  it("returns the consent id from a granted family-svc response", async () => {
    let receivedBody: any = null;
    globalThis.fetch = async (_url, init) => {
      receivedBody = JSON.parse((init as any).body as string);
      return new Response(JSON.stringify({ granted: true, consentRecordId: "rec-7" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    const id = await verifyTutorConsent({
      tenantId: "t",
      learnerId: "l",
      tutorKey: "compass",
      ageBand: "10-12",
    });
    assert.equal(id, "rec-7");
    assert.equal(receivedBody.tutorKey, "compass");
    assert.equal(receivedBody.ageBand, "10-12");
  });

  it("throws 403 ConsentError on 404 (no consent on file)", async () => {
    globalThis.fetch = async () => new Response(null, { status: 404 });
    await assert.rejects(
      verifyTutorConsent({ tenantId: "t", learnerId: "l", tutorKey: "harmony" }),
      (err: unknown) => err instanceof ConsentError && err.status === 403,
    );
  });

  it("throws 403 ConsentError when family-svc reports revoked", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ granted: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    await assert.rejects(
      verifyTutorConsent({ tenantId: "t", learnerId: "l", tutorKey: "harmony" }),
      (err: unknown) => err instanceof ConsentError && err.status === 403,
    );
  });

  it("sends family-svc's tutor verify route exactly the request it authenticates and reads", async () => {
    // Resolved per call, so a deployment's env (and this test) decides the
    // target and the key — not whatever was set when the module loaded.
    process.env.FAMILY_SVC_URL = "http://family.test:3007/";
    const prevKey = process.env.INTERNAL_SERVICE_KEY;
    process.env.INTERNAL_SERVICE_KEY = "shared-internal-key";
    let seen: { url: string; method?: string; headers: Record<string, string>; body: any } | null = null;
    globalThis.fetch = async (url, init) => {
      seen = {
        url: String(url),
        method: (init as RequestInit).method,
        headers: (init as RequestInit).headers as Record<string, string>,
        body: JSON.parse(String((init as RequestInit).body)),
      };
      return new Response(JSON.stringify({ granted: true, consentRecordId: "rec-9" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    try {
      const id = await verifyTutorConsent({
        tenantId: "11111111-1111-4111-8111-111111111111",
        learnerId: "22222222-2222-4222-8222-222222222222",
        tutorKey: "harmony",
        ageBand: "6-9",
      });
      assert.equal(id, "rec-9");
      assert.ok(seen, "fetch must be called");
      const s = seen as unknown as NonNullable<typeof seen>;
      assert.equal(s.url, "http://family.test:3007/api/family/internal/tutor/consent/verify");
      assert.equal(s.method, "POST");
      assert.equal(s.headers["x-internal-key"], "shared-internal-key");
      assert.equal(s.headers["content-type"], "application/json");
      assert.deepEqual(s.body, {
        tenantId: "11111111-1111-4111-8111-111111111111",
        learnerId: "22222222-2222-4222-8222-222222222222",
        tutorKey: "harmony",
        ageBand: "6-9",
      });
    } finally {
      if (prevKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = prevKey;
    }
  });

  it("maps family-svc's typed refusals to a 403 ConsentError carrying the reason", async () => {
    for (const [status, reason] of [
      [403, "withdrawn"],
      [403, "revoked"],
      [403, "expired"],
      [404, "no_record"],
      [404, "learner_not_found"],
    ] as const) {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({ error: "refused", granted: false, code: "tutor_consent_required", reason }),
          { status, headers: { "content-type": "application/json" } },
        );
      await assert.rejects(
        verifyTutorConsent({ tenantId: "t", learnerId: "l", tutorKey: "harmony" }),
        (err: unknown) =>
          err instanceof ConsentError && err.status === 403 && err.reason === reason,
        `${status} ${reason}`,
      );
    }
  });

  it("an internal-auth or server failure is a 502, never read as a consent answer", async () => {
    for (const status of [401, 400, 500, 503]) {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ error: "x" }), {
          status,
          headers: { "content-type": "application/json" },
        });
      await assert.rejects(
        verifyTutorConsent({ tenantId: "t", learnerId: "l", tutorKey: "harmony" }),
        (err: unknown) => err instanceof ConsentError && err.status === 502,
        String(status),
      );
    }
  });

  it("throws 502 ConsentError on network failure", async () => {
    globalThis.fetch = async () => {
      throw new TypeError("network down");
    };
    await assert.rejects(
      verifyTutorConsent({ tenantId: "t", learnerId: "l", tutorKey: "harmony" }),
      (err: unknown) => err instanceof ConsentError && err.status === 502,
    );
  });
});
