/**
 * End-to-end Web Stage Speech & Homework Eligibility verification:
 *   - Degraded non-acoustic language availability (`acousticEvidence: false`) vs live (`acousticEvidence: true`)
 *   - 4-condition eligibility gate (`resolveLearnerSpeechCaptureEligibility`)
 *   - `POST /api/learner/stage/speech-attempts` mid-capture consent revocation,
 *     mid-capture kill switch (`AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE=1`), aborted
 *     request signal, and unapproved `x-aivo-capture-build` rejection.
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

const realFetch = globalThis.fetch;
let T: string;

const samplePayload = {
  ref: { sessionId: "sess-e2e-1", problemId: "prob-1", revision: 1 },
  commandId: "cmd-e2e-1",
  purpose: "assessed-speech",
  locale: "en-US",
  mimeType: "audio/webm",
  audioBase64: Buffer.from("synthetic-voice-pcm-frame").toString("base64"),
};

const validReceipt = {
  version: "speech-attempt-receipt@v1",
  attemptId: "6f1c3a7e-1b2c-4d5e-8f90-123456789abc",
  digest: "d".repeat(64),
};

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-stage-speech-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  await db
    .insert(s.learners)
    .values({
      id: "learner-speech-1",
      tenantId: T,
      firstName: "Nora",
      lastName: "Patel",
      grade: "Grade 3",
      guardianIds: ["guardian-speech-1"],
    })
    .onConflictDoNothing();
}, 120_000);

afterEach(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE;
  delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
  delete process.env.SPEECH_EVAL_SVC_URL;
  delete process.env.FAMILY_SVC_URL;
  const { __resetWebTenantFlagCacheForTests, __setWebTenantFlagLoaderForTests } = await import(
    "@/server/services/tenant-flags"
  );
  __setWebTenantFlagLoaderForTests(null);
  __resetWebTenantFlagCacheForTests();
});

describe("Stage speech capabilities, submission zero-retention gates, and Homework 4-condition eligibility", () => {
  it("allows degraded transcript-safe languages with acousticEvidence: false, and live with acousticEvidence: true", async () => {
    process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "true";
    process.env.SPEECH_EVAL_SVC_URL = "http://speech.internal";

    const { getDb } = await import("@/server/db/client");
    const { recordConsent, setSpeechCaptureConsent } = await import("@/server/services/compliance/consent");
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const { GET } = await import("@/app/api/learner/stage/speech-attempts/route");

    const db = await getDb();
    const guardian = { id: "guardian-speech-1", role: "parent" as const, tenantId: T };
    await recordConsent(db, guardian, {
      learnerId: "learner-speech-1",
      guardianId: "guardian-speech-1",
      method: "signed_form",
    });
    await setSpeechCaptureConsent(db, guardian, "learner-speech-1", true);

    currentCookie = await sealSession({
      userId: "learner-speech-1",
      role: "learner",
      tenantId: T,
      accessToken: "tok-learner-1",
    });

    // Degraded transcript-safe scorer -> offered with acousticEvidence: false
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          mode: "live",
          provider: { bound: true },
          scoringMethod: { id: "token-coverage", version: "1.0.0", grade: "degraded" },
          languages: [
            { language: "en-US", state: "degraded" },
            { language: "es-ES", state: "degraded" },
            { language: "ja-JP", state: "unavailable" },
          ],
        }),
        { status: 200 },
      ),
    ) as typeof fetch;

    const degRes = await GET(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        headers: { "x-aivo-capture-build": "web-stage@1" },
      }),
    );
    expect(degRes.status).toBe(200);
    expect(await degRes.json()).toEqual({
      policyVersion: "token-coverage-1.0.0",
      languages: ["en-US", "es-ES"],
      consented: true,
      acousticEvidence: false,
    });

    // Qualified live acoustic scorer -> offered with acousticEvidence: true
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          mode: "live",
          provider: { bound: true },
          scoringMethod: { id: "gop-acoustic", version: "2.0.0", grade: "qualified" },
          languages: [{ language: "en-US", state: "live" }],
        }),
        { status: 200 },
      ),
    ) as typeof fetch;

    const liveRes = await GET(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        headers: { "x-aivo-capture-build": "web-stage@1" },
      }),
    );
    expect(await liveRes.json()).toEqual({
      policyVersion: "gop-acoustic-2.0.0",
      languages: ["en-US"],
      consented: true,
      acousticEvidence: true,
    });

    // Unapproved capture build -> consented: false, acousticEvidence: false, 0 upstream calls
    const spyFetch = vi.fn();
    globalThis.fetch = spyFetch as unknown as typeof fetch;
    const badBuildRes = await GET(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        headers: { "x-aivo-capture-build": "rogue-client@99" },
      }),
    );
    expect(await badBuildRes.json()).toEqual({
      policyVersion: null,
      languages: [],
      consented: false,
      acousticEvidence: false,
    });
    expect(spyFetch).not.toHaveBeenCalled();
  });

  it("enforces POST submission build gate, mid-capture consent revocation, mid-capture kill switch, and abort signal", async () => {
    process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "true";
    process.env.SPEECH_EVAL_SVC_URL = "http://speech.internal";

    const { getDb } = await import("@/server/db/client");
    const { recordConsent, setSpeechCaptureConsent } = await import("@/server/services/compliance/consent");
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const { POST } = await import("@/app/api/learner/stage/speech-attempts/route");

    const db = await getDb();
    const guardian = { id: "guardian-speech-1", role: "parent" as const, tenantId: T };
    await recordConsent(db, guardian, {
      learnerId: "learner-speech-1",
      guardianId: "guardian-speech-1",
      method: "signed_form",
    });
    await setSpeechCaptureConsent(db, guardian, "learner-speech-1", true);

    currentCookie = await sealSession({
      userId: "learner-speech-1",
      role: "learner",
      tenantId: T,
      accessToken: "tok-learner-1",
    });

    // 1. Unapproved build -> 422 unsupported with 0 upstream calls
    const zeroFetch = vi.fn();
    globalThis.fetch = zeroFetch as unknown as typeof fetch;
    const unapprovedRes = await POST(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-aivo-capture-build": "tampered@0",
        },
        body: JSON.stringify(samplePayload),
      }),
    );
    expect(unapprovedRes.status).toBe(422);
    expect(await unapprovedRes.json()).toMatchObject({ reason: "unsupported" });
    expect(zeroFetch).not.toHaveBeenCalled();

    // 2. Valid consented attempt -> 200 receipt + x-aivo-capture-build forwarded
    let capturedHeaders: Headers | null = null;
    globalThis.fetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify({
          status: "accepted",
          transcript: "twenty four",
          receipt: validReceipt,
          binding: {
            learnerId: "learner-speech-1",
            sessionId: "sess-e2e-1",
            stepId: "prob-1",
            attemptKey: "cmd-e2e-1",
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const okRes = await POST(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-aivo-capture-build": "web-stage@1",
        },
        body: JSON.stringify(samplePayload),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(capturedHeaders!.get("x-aivo-capture-build")).toBe("web-stage@1");

    // 3. Mid-capture guardian revocation while upstream evaluation is in flight -> 403 { reason: "revoked" }
    globalThis.fetch = vi.fn(async () => {
      await setSpeechCaptureConsent(db, guardian, "learner-speech-1", false);
      return new Response(
        JSON.stringify({
          status: "accepted",
          transcript: "revoked mid flight",
          receipt: validReceipt,
          binding: {
            learnerId: "learner-speech-1",
            sessionId: "sess-e2e-1",
            stepId: "prob-1",
            attemptKey: "cmd-e2e-1",
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const midRevokeRes = await POST(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        method: "POST",
        headers: { "content-type": "application/json", "x-aivo-capture-build": "web-stage@1" },
        body: JSON.stringify(samplePayload),
      }),
    );
    expect(midRevokeRes.status).toBe(403);
    expect(await midRevokeRes.json()).toMatchObject({ reason: "revoked" });

    // Re-grant and test mid-capture kill switch flip -> 403 { reason: "revoked" }
    await setSpeechCaptureConsent(db, guardian, "learner-speech-1", true);
    globalThis.fetch = vi.fn(async () => {
      process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE = "1";
      return new Response(
        JSON.stringify({
          status: "accepted",
          transcript: "killed mid flight",
          receipt: validReceipt,
          binding: {
            learnerId: "learner-speech-1",
            sessionId: "sess-e2e-1",
            stepId: "prob-1",
            attemptKey: "cmd-e2e-1",
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const midKillRes = await POST(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        method: "POST",
        headers: { "content-type": "application/json", "x-aivo-capture-build": "web-stage@1" },
        body: JSON.stringify(samplePayload),
      }),
    );
    expect(midKillRes.status).toBe(403);
    expect(await midKillRes.json()).toMatchObject({ reason: "revoked" });

    // 4. Aborted client request signal -> 403 { reason: "revoked" }
    delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
    const controller = new AbortController();
    controller.abort();
    const abortedRes = await POST(
      new Request("http://localhost/api/learner/stage/speech-attempts", {
        method: "POST",
        headers: { "content-type": "application/json", "x-aivo-capture-build": "web-stage@1" },
        body: JSON.stringify(samplePayload),
        signal: controller.signal,
      }),
    );
    expect(abortedRes.status).toBe(403);
    expect(await abortedRes.json()).toMatchObject({ reason: "revoked" });
  });

  it("enforces all 4 conditions in resolveLearnerSpeechCaptureEligibility for Homework & Stage UI", async () => {
    process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "true";
    process.env.SPEECH_EVAL_SVC_URL = "http://speech.internal";

    const { resolveLearnerSpeechCaptureEligibility } = await import("@/server/services/learner-stage-config");
    const actor = { userId: "learner-speech-1", role: "learner", tenantId: T };

    // All 4 conditions satisfied -> speechCaptureEnabled: true
    const eligible = await resolveLearnerSpeechCaptureEligibility(actor, {
      locale: "en-US",
      captureBuild: "web-homework@1",
      checkConsent: async () => true,
    });
    expect(eligible).toMatchObject({
      speechCaptureEnabled: true,
      stageRealSpeechCapture: true,
      consented: true,
      providerConfigured: true,
      localeSupported: true,
      approvedCaptureBuild: true,
      acousticEvidence: false,
      reasons: [],
    });

    // Condition 1: Kill switch active -> feature_disabled
    process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE = "1";
    const killed = await resolveLearnerSpeechCaptureEligibility(actor, {
      locale: "en-US",
      captureBuild: "web-homework@1",
      checkConsent: async () => true,
    });
    expect(killed.speechCaptureEnabled).toBe(false);
    expect(killed.reasons).toContain("feature_disabled");
    delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;

    // Condition 2: Missing guardian consent -> consent_required
    const unconsented = await resolveLearnerSpeechCaptureEligibility(actor, {
      locale: "en-US",
      captureBuild: "web-homework@1",
      checkConsent: async () => false,
    });
    expect(unconsented.speechCaptureEnabled).toBe(false);
    expect(unconsented.reasons).toContain("consent_required");

    // Condition 3: Unsupported locale -> language_unsupported
    const unsupportedLocale = await resolveLearnerSpeechCaptureEligibility(actor, {
      locale: "tlh-KL",
      supportedLocales: ["en-US", "es-ES"],
      captureBuild: "web-homework@1",
      checkConsent: async () => true,
    });
    expect(unsupportedLocale.speechCaptureEnabled).toBe(false);
    expect(unsupportedLocale.reasons).toContain("language_unsupported");

    // Condition 4: Unapproved build -> unapproved_capture_build
    const badBuild = await resolveLearnerSpeechCaptureEligibility(actor, {
      locale: "en-US",
      captureBuild: "unknown-client@0",
      checkConsent: async () => true,
    });
    expect(badBuild.speechCaptureEnabled).toBe(false);
    expect(badBuild.reasons).toContain("unapproved_capture_build");
  });
});
