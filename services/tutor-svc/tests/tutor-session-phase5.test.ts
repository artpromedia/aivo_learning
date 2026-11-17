/**
 * Phase 5 — route-level specialisations:
 *   - starter content-pack fallback when body.contentPack is omitted
 *   - Echo delegates the live audio loop to Speech Buddy
 *   - Vigor accepts and echoes a `dapeProfile` for the chat layer
 *   - generic consent gate (dev short-circuit) is exercised via env
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";

// The caller's tenant scope, sent the way the real auth hook reads it.
const DEV_TENANT = { "x-tenant-id": "t-dev" };

describe("tutor-svc plan route — Phase 5 specialisations", () => {
  let app: FastifyInstance;
  const envSnapshot: Record<string, string | undefined> = {};

  before(async () => {
    envSnapshot.TUTOR_DEV_CONSENTS = process.env.TUTOR_DEV_CONSENTS;
    // Consent is verified server-side in the caller's tenant scope; the
    // non-production dev allow-list grants it for these fixtures.
    process.env.TUTOR_DEV_CONSENTS = "t-dev:l-dev:dev-consent,t-dev:l1:c-existing";
    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      // Mirrors lib/tenant.ts: a service caller's tenant scope is x-tenant-id.
      const tenantHeader = req.headers["x-tenant-id"];
      (req as any).auth = {
        sub: "service",
        role: "service",
        tenantId: typeof tenantHeader === "string" ? tenantHeader.trim() : "",
        serviceName: "web-bff",
      };
    });
    registerTutorSessionRoutes(app, {} as any);
    await app.ready();
  });

  after(async () => {
    if (envSnapshot.TUTOR_DEV_CONSENTS === undefined) delete process.env.TUTOR_DEV_CONSENTS;
    else process.env.TUTOR_DEV_CONSENTS = envSnapshot.TUTOR_DEV_CONSENTS;
    await app.close();
  });

  it("serves the REAL authored pack when the request omits one (Sprint 05)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: DEV_TENANT,
      payload: { learnerId: "l1", consentRecordId: "c-existing" },
    });
    assert.equal(res.statusCode, 200);
    const plan = res.json() as {
      contentPackSource: string;
      activities: unknown[];
    };
    // Sprint 05: defaultContentPackRefs are dereferenced for real — nova's
    // math-k-fall-2026 (hand-authored) is the default planSession source;
    // the engineering starter scaffold is only the last fallback for tutors
    // whose authored pack hasn't shipped.
    assert.equal(plan.contentPackSource, "authored");
    assert.ok(Array.isArray(plan.activities) && plan.activities.length > 0);
  });

  it("returns a Speech Buddy delegate marker for echo", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/echo/plan",
      headers: DEV_TENANT,
      payload: { learnerId: "l1", consentRecordId: "c-existing" },
    });
    assert.equal(res.statusCode, 200);
    const plan = res.json() as {
      delegate?: { kind: string; endpoint: string };
    };
    assert.ok(plan.delegate, "echo plan must carry a delegate marker");
    assert.equal(plan.delegate?.kind, "speech-buddy");
    assert.match(plan.delegate?.endpoint ?? "", /speech-buddy/);
  });

  it("does NOT delegate for non-echo tutors", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: DEV_TENANT,
      payload: { learnerId: "l1", consentRecordId: "c-existing" },
    });
    const plan = res.json() as { delegate?: unknown };
    assert.equal(plan.delegate, undefined);
  });

  it("Vigor echoes a supplied dapeProfile on the response", async () => {
    const dapeProfile = {
      active: true,
      source: "service+goal",
      totalMotorGoals: 3,
      categories: [{ id: "locomotor", label: "Locomotor", goalCount: 2, sampleGoal: "..." }],
    };
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/vigor/plan",
      headers: DEV_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c-existing",
        dapeProfile,
      },
    });
    assert.equal(res.statusCode, 200);
    const plan = res.json() as { dapeProfile?: typeof dapeProfile };
    assert.deepEqual(plan.dapeProfile, dapeProfile);
  });

  it("Nova does NOT echo dapeProfile (Vigor-only field)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: DEV_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c-existing",
        dapeProfile: { active: true, source: "goal", totalMotorGoals: 1, categories: [] },
      },
    });
    const plan = res.json() as { dapeProfile?: unknown };
    assert.equal(plan.dapeProfile, undefined);
  });

  it("uses TUTOR_DEV_CONSENTS to grant a missing consent for harmony", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/harmony/plan",
      headers: DEV_TENANT,
      payload: {
        learnerId: "l-dev",
        tenantId: "t-dev",
        // no consentRecordId — the dev consent registry should resolve it.
      },
    });
    assert.equal(res.statusCode, 200, `expected 200, got ${res.statusCode}: ${res.body}`);
    const plan = res.json() as { contentPackSource: string };
    // We didn't supply a content pack either; harmony's REAL authored pack
    // (sel-k-fall-2026, owner directive: all subjects authored) kicks in.
    assert.equal(plan.contentPackSource, "authored");
  });

  it("refuses with family-svc's typed reason when the guardian's consent is not in effect", async () => {
    const originalFetch = globalThis.fetch;
    let calledUrl = "";
    globalThis.fetch = (async (url: string | URL | Request) => {
      calledUrl = String(url);
      return new Response(
        JSON.stringify({
          error: "Tutor consent is not in effect (withdrawn)",
          granted: false,
          code: "tutor_consent_required",
          reason: "withdrawn",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutors/harmony/plan",
        headers: { "x-tenant-id": "t-withdrawn" },
        payload: { learnerId: "l-withdrawn", tenantId: "t-withdrawn" },
      });
      assert.match(calledUrl, /\/api\/family\/internal\/tutor\/consent\/verify$/);
      assert.equal(res.statusCode, 403, res.body);
      const body = res.json() as { code: string; reason?: string };
      assert.equal(body.code, "consent_check_failed");
      assert.equal(body.reason, "withdrawn");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("still 403s for a consent-required tutor when no tenantId is provided", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/harmony/plan",
      payload: { learnerId: "l-no-tenant" },
    });
    // The verifier needs a tenantId to call family-svc; without it we
    // fall through to checkPolicy which raises consent_missing → 403.
    assert.equal(res.statusCode, 403);
  });

  it("C9: preserves authored level variants without generic transforms and excludes undeclared levels", async () => {
    const customPack = {
      id: "c9-route-pack",
      title: "C9 Route Pack",
      version: "1.0.0",
      schemaVersion: 1,
      subject: "math",
      gradeBand: "K",
      skillGraphRefs: ["ccss-math.k"],
      publisher: { name: "AIVO" },
      license: "Proprietary",
      publishedAt: "2026-08-01T00:00:00Z",
      assets: [],
      activities: [
        {
          id: "c9-std-only",
          title: "Standard Only",
          skillId: "ccss-math.K.CC.A.1",
          type: "multiple_choice",
          prompt: "Standard only prompt",
          difficulty: "core",
          choices: [
            { id: "a", label: "1", correct: true },
            { id: "b", label: "2", correct: false },
          ],
          adaptations: { functioningLevels: ["STANDARD"] },
        },
        {
          id: "c9-low-verbal",
          title: "Low Verbal Authored",
          skillId: "ccss-math.K.CC.A.2",
          type: "multiple_choice",
          prompt: "Count the blocks.",
          difficulty: "core",
          choices: [
            { id: "a", label: "1", correct: false },
            { id: "b", label: "2", correct: true },
            { id: "c", label: "3", correct: false },
            { id: "d", label: "4", correct: false },
          ],
          adaptations: {
            functioningLevels: ["STANDARD", "LOW_VERBAL"],
            maxOnScreenChoices: 4,
            variants: {
              LOW_VERBAL: {
                prompt: "Tap 2.",
                responseMode: "selection",
                supports: ["visual_blocks"],
              },
            },
          },
        },
      ],
    };

    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: DEV_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c-existing",
        functioningLevel: "LOW_VERBAL",
        contentPack: customPack,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const plan = res.json() as { activities: Array<{ id: string; prompt: string; tags?: string[]; choices?: unknown[] }> };
    assert.deepEqual(plan.activities.map((a) => a.id), ["c9-low-verbal"]);
    assert.equal(plan.activities[0]!.prompt, "Tap 2.");
    assert.ok(plan.activities[0]!.tags?.includes("authored_variant"));
    assert.equal(plan.activities[0]!.choices?.length, 4);

    // A pack with zero activities declaring the requested level fails cleanly (400 no_activities_for_level).
    const denied = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: DEV_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c-existing",
        functioningLevel: "LOW_VERBAL",
        contentPack: { ...customPack, activities: [customPack.activities[0]!] },
      },
    });
    assert.equal(denied.statusCode, 400, denied.body);
    assert.equal((denied.json() as { code: string }).code, "no_activities_for_level");
  });
});

