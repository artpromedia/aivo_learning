/**
 * Guardian `speech_capture` consent flow across web COPPA ledger,
 * `family-svc` `/api/family/learners/:learnerId/speech-capture/consent`,
 * `data-governance-svc` (`consentTypes: ["speech_capture"]`), and
 * `speech-eval-svc` (`POST /__governance/erase` immediate purge on revoke).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type Envelope<T> = { status: string; data?: T; error?: { code: string; message?: string } };
async function json<T>(res: Response) {
  return (await res.json()) as Envelope<T>;
}

const realFetch = globalThis.fetch;
let T: string;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-speech-consent-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "true";
  delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;

  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  await db
    .insert(s.learners)
    .values([
      {
        id: "sc-maya",
        tenantId: T,
        firstName: "Maya",
        lastName: "Chen",
        grade: "Grade 3",
        guardianIds: ["sc-parent"],
      },
      {
        id: "sc-other",
        tenantId: T,
        firstName: "Leo",
        lastName: "Rivera",
        grade: "Grade 5",
        guardianIds: ["sc-other-parent"],
      },
    ])
    .onConflictDoNothing();
}, 120_000);

afterEach(async () => {
  globalThis.fetch = realFetch;
  delete process.env.DATA_GOVERNANCE_SVC_URL;
  delete process.env.FAMILY_SVC_URL;
  delete process.env.SPEECH_EVAL_SVC_URL;
  delete process.env.INTERNAL_SERVICE_KEY;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  const { __resetWebTenantFlagCacheForTests, __setWebTenantFlagLoaderForTests } = await import(
    "@/server/services/tenant-flags"
  );
  __setWebTenantFlagLoaderForTests(null);
  __resetWebTenantFlagCacheForTests();
});

describe("speech_capture guardian consent routes & cross-service reconciliation", () => {
  it("blocks speech_capture grant before base COPPA consent and blocks non-guardians", async () => {
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const { PUT } = await import("@/app/api/compliance/consent/speech-capture/route");

    // District admin cannot grant speech_capture (guardian authority required).
    currentCookie = await sealSession({ userId: "sc-admin", role: "district_admin", tenantId: T });
    const adminRes = await PUT(
      new Request("http://localhost/api/compliance/consent/speech-capture", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "sc-maya" }),
      }),
    );
    expect(adminRes.status).toBe(403);
    expect((await json(adminRes)).error?.code).toBe("CONSENT_AUTHORITY_REQUIRED");

    // Stranger parent cannot grant speech_capture for another family's learner.
    currentCookie = await sealSession({ userId: "sc-parent", role: "parent", tenantId: T });
    const strangerRes = await PUT(
      new Request("http://localhost/api/compliance/consent/speech-capture", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "sc-other" }),
      }),
    );
    expect(strangerRes.status).toBe(403);
    expect((await json(strangerRes)).error?.code).toBe("CONSENT_AUTHORITY_REQUIRED");

    // Guardian attempting speech_capture BEFORE base parental consent gets 409 BASE_CONSENT_REQUIRED.
    const noBaseRes = await PUT(
      new Request("http://localhost/api/compliance/consent/speech-capture", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "sc-maya" }),
      }),
    );
    expect(noBaseRes.status).toBe(409);
    expect((await json(noBaseRes)).error?.code).toBe("BASE_CONSENT_REQUIRED");
  });

  it("unifies grant, review, and revoke across web ledger, family-svc, data-governance-svc, and speech-eval purge", async () => {
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const { GET: getBase, POST: postBase } = await import("@/app/api/compliance/consent/route");
    const { GET: getSpeech, PUT: putSpeech, DELETE: deleteSpeech } = await import(
      "@/app/api/compliance/consent/speech-capture/route"
    );
    const { getDb } = await import("@/server/db/client");
    const { hasActiveConsent, hasSpeechCaptureConsent } = await import("@/server/services/compliance/consent");

    process.env.DATA_GOVERNANCE_SVC_URL = "http://governance.internal";
    process.env.FAMILY_SVC_URL = "http://family.internal";
    process.env.SPEECH_EVAL_SVC_URL = "http://speech.internal";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-secret-key";
    process.env.INTERNAL_SERVICE_TOKEN = "test-internal-service-token-32-chars!!";

    const outboundCalls: Array<{ url: string; method: string; body: unknown }> = [];
    let familyStatus: "none" | "granted" | "revoked" = "none";

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const parsedBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      outboundCalls.push({ url, method, body: parsedBody });

      if (url.startsWith("http://governance.internal/api/data-governance/internal/consents")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.startsWith("http://family.internal/api/family/learners/sc-maya/speech-capture/consent")) {
        if (method === "PUT") familyStatus = "granted";
        if (method === "DELETE") familyStatus = "revoked";
        const nowIso = new Date().toISOString();
        return new Response(
          JSON.stringify({
            learnerId: "sc-maya",
            tenantId: T,
            stageRealSpeechCaptureEnabled: true,
            consent: {
              id: familyStatus === "none" ? null : "fam-consent-1",
              consentType: "speech_capture",
              status: familyStatus,
              grantedByUserId: familyStatus === "none" ? null : "sc-parent",
              effectiveFrom: familyStatus === "none" ? null : nowIso,
              effectiveUntil: null,
              revokedAt: familyStatus === "revoked" ? nowIso : null,
              updatedAt: familyStatus === "none" ? null : nowIso,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "http://speech.internal/__governance/erase") {
        return new Response(JSON.stringify({ erased: true, counts: { speech_eval_attempts: 2 } }), { status: 200 });
      }
      return realFetch(input as RequestInfo, init);
    }) as typeof fetch;

    currentCookie = await sealSession({
      userId: "sc-parent",
      role: "parent",
      tenantId: T,
      accessToken: "tok-parent-1",
    });

    // 1. Grant base COPPA consent first.
    const grantRes = await postBase(
      new Request("http://localhost/api/compliance/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "grant", learnerId: "sc-maya", method: "signed_form" }),
      }),
    );
    expect(grantRes.status).toBe(200);

    // Base consent does NOT imply speech_capture.
    const initialSpeech = await json<{
      baseConsentActive: boolean;
      stageRealSpeechCaptureEnabled: boolean;
      consent: { status: string };
    }>(await getSpeech(new Request("http://localhost/api/compliance/consent/speech-capture?learnerId=sc-maya")));
    expect(initialSpeech.data?.baseConsentActive).toBe(true);
    expect(initialSpeech.data?.stageRealSpeechCaptureEnabled).toBe(true);
    expect(initialSpeech.data?.consent.status).toBe("none");

    // 2. Grant speech_capture via PUT /api/compliance/consent/speech-capture.
    outboundCalls.length = 0;
    const putRes = await putSpeech(
      new Request("http://localhost/api/compliance/consent/speech-capture", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          learnerId: "sc-maya",
          evidenceRef: "settings-web:parent-privacy-consent:speech-capture",
        }),
      }),
    );
    expect(putRes.status).toBe(200);
    const putBody = await json<{ consent: { status: string; consentType: string } }>(putRes);
    expect(putBody.data?.consent).toMatchObject({
      consentType: "speech_capture",
      status: "granted",
    });

    // Verify governance forwarder received `consentTypes: ["speech_capture"]` and family-svc received PUT.
    expect(
      outboundCalls.some(
        (c) =>
          c.url === "http://governance.internal/api/data-governance/internal/consents" &&
          c.method === "POST" &&
          JSON.stringify(c.body).includes('"speech_capture"'),
      ),
    ).toBe(true);
    expect(
      outboundCalls.some(
        (c) =>
          c.url === "http://family.internal/api/family/learners/sc-maya/speech-capture/consent" &&
          c.method === "PUT",
      ),
    ).toBe(true);

    // Default GET /api/compliance/consent?learnerId=sc-maya preserves exact legacy shape;
    // ?include=speech_capture exposes unified speech_capture status.
    const legacyBase = await json<Record<string, unknown>>(
      await getBase(new Request("http://localhost/api/compliance/consent?learnerId=sc-maya")),
    );
    expect(legacyBase.data).toEqual({ learnerId: "sc-maya", active: true, thirdPartyAi: false });

    const enrichedBase = await json<{ speechCapture: boolean; consent: { status: string } }>(
      await getBase(
        new Request("http://localhost/api/compliance/consent?learnerId=sc-maya&include=speech_capture"),
      ),
    );
    expect(enrichedBase.data?.speechCapture).toBe(true);
    expect(enrichedBase.data?.consent.status).toBe("granted");

    // 3. Withdraw speech_capture via DELETE /api/compliance/consent/speech-capture.
    outboundCalls.length = 0;
    const delRes = await deleteSpeech(
      new Request("http://localhost/api/compliance/consent/speech-capture?learnerId=sc-maya", {
        method: "DELETE",
      }),
    );
    expect(delRes.status).toBe(200);
    const delBody = await json<{ revoked: boolean; consent: { status: string } }>(delRes);
    expect(delBody.data?.revoked).toBe(true);
    expect(delBody.data?.consent.status).toBe("revoked");

    // Base COPPA consent remains active while speech_capture is false!
    const db = await getDb();
    expect(await hasActiveConsent(db, T, "sc-maya")).toBe(true);
    expect(await hasSpeechCaptureConsent(db, T, "sc-maya")).toBe(false);

    // Governance withdrawal + family-svc DELETE + immediate speech-eval-svc /__governance/erase purge all fired!
    expect(
      outboundCalls.some(
        (c) =>
          c.url === "http://governance.internal/api/data-governance/internal/consents" &&
          c.method === "POST" &&
          (c.body as { granted?: boolean })?.granted === false,
      ),
    ).toBe(true);
    expect(
      outboundCalls.some(
        (c) =>
          c.url === "http://family.internal/api/family/learners/sc-maya/speech-capture/consent" &&
          c.method === "DELETE",
      ),
    ).toBe(true);
    expect(
      outboundCalls.some(
        (c) =>
          c.url === "http://speech.internal/__governance/erase" &&
          c.method === "POST" &&
          (c.body as { subjectId?: string; tenantId?: string })?.subjectId === "sc-maya" &&
          (c.body as { subjectId?: string; tenantId?: string })?.tenantId === T,
      ),
    ).toBe(true);
  });

  it("fails closed when family-svc reports expired effectiveUntil or cross-tenant mismatch", async () => {
    const { getDb } = await import("@/server/db/client");
    const { getSpeechCaptureConsentRecord, hasSpeechCaptureConsent } = await import(
      "@/server/services/compliance/consent"
    );
    const db = await getDb();
    process.env.FAMILY_SVC_URL = "http://family.internal";

    // Case 1: Expired effectiveUntil -> status coerced to "expired" and hasSpeechCaptureConsent === false.
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          learnerId: "sc-maya",
          tenantId: T,
          consent: {
            id: "exp-1",
            consentType: "speech_capture",
            status: "granted",
            grantedByUserId: "sc-parent",
            effectiveFrom: "2026-01-01T00:00:00.000Z",
            effectiveUntil: "2026-02-01T00:00:00.000Z",
            revokedAt: null,
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
    ) as typeof fetch;

    const expiredRecord = await getSpeechCaptureConsentRecord(db, T, "sc-maya", {
      accessToken: "tok-1",
      now: new Date("2026-11-17T00:00:00.000Z"),
    });
    expect(expiredRecord.status).toBe("expired");
    expect(
      await hasSpeechCaptureConsent(db, T, "sc-maya", {
        accessToken: "tok-1",
        now: new Date("2026-11-17T00:00:00.000Z"),
      }),
    ).toBe(false);

    // Case 2: Cross-tenant mismatch -> status "none" and hasSpeechCaptureConsent === false.
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          learnerId: "sc-maya",
          tenantId: "wrong-tenant-999",
          consent: {
            id: "other-1",
            consentType: "speech_capture",
            status: "granted",
            grantedByUserId: "other-parent",
            effectiveFrom: "2026-01-01T00:00:00.000Z",
            effectiveUntil: null,
            revokedAt: null,
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
    ) as typeof fetch;

    expect(await hasSpeechCaptureConsent(db, T, "sc-maya", { accessToken: "tok-1" })).toBe(false);
  });
});
