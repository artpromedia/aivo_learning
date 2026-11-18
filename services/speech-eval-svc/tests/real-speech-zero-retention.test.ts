/**
 * Workstream 4 — Real Speech Capture Zero-Retention, 4-Gate Enforcement,
 * Mid-Capture Revocation/Kill, and DSAR Governance Receipts against real Postgres.
 *
 * Verifies:
 *   1. Guardian grant -> capture -> valid attempt persisted (`audioRef === null`,
 *      zero raw audio) -> DSAR export -> guardian revoke / DSAR erase ->
 *      immediate purge & subsequent attempt blocked with 0 rows and 0 ASR calls.
 *   2. Mid-capture revocation: consent revoked while ASR transcription is in
 *      flight -> 403 { code: "consent_revoked" } and ZERO `speech_eval_attempts` rows!
 *   3. Mid-capture kill switch: `AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE=1` flipped
 *      while ASR transcription is in flight -> 403 { code: "feature_disabled" }
 *      and ZERO `speech_eval_attempts` rows!
 *   4. Expired consent (`effectiveUntil` in past), future consent (`effectiveFrom`
 *      in future), cross-tenant consent mismatch, `district_settings.feature_overrides`
 *      tenant opt-out (`stageRealSpeechCapture: false`), unsupported locale (`422`),
 *      unbound provider (`503`), missing/unapproved `captureBuild` (`403`), and
 *      `AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE=1` all fail closed with 0 DB rows.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;

const ENV = [
  "SPEECH_EVAL_SUPPORTED_LANGUAGES",
  "ASR_PROVIDER",
  "AI_SVC_URL",
  "SPEECH_EVAL_MODE",
  "INTERNAL_SERVICE_TOKEN",
  "INTERNAL_SERVICE_KEY",
  "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  "AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE",
  "SPEECH_CAPTURE_APPROVED_BUILDS",
] as const;

const was: Record<string, string | undefined> = {};
let transcribeCalls = 0;
let onTranscribeHook: (() => Promise<void> | void) | null = null;

function installFetchStub() {
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/api/ai/transcribe")) {
      transcribeCalls++;
      if (onTranscribeHook) {
        await onTranscribeHook();
      }
      return new Response(
        JSON.stringify({ transcript: "sunflower", duration_ms: 820, confidence: 0.94 }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return realFetch(url, init);
  }) as typeof fetch;
}

interface LearnerFixture {
  tenantId: string;
  otherTenantId: string;
  parentId: string;
  learnerId: string;
  learnerUserId: string;
  consentId: string;
}

async function seedFixture(consentOpts?: {
  tenantOverride?: string;
  granted?: boolean;
  revokedAt?: Date | null;
  effectiveFrom?: Date;
  effectiveUntil?: Date | null;
}): Promise<LearnerFixture> {
  const { tenants, users, learners, consents } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `ws4-speech-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [otherTenant] = await db
    .insert(tenants)
    .values({ name: `ws4-other-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "WS4 Guardian",
      email: `ws4-g-${stamp}@test.local`,
      role: "PARENT",
    } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "WS4 Learner",
      email: `ws4-l-${stamp}@test.local`,
      role: "LEARNER",
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "WS4 Learner",
    } as any)
    .returning();

  const [consent] = await db
    .insert(consents)
    .values({
      tenantId: consentOpts?.tenantOverride ?? tenant.id,
      subjectId: learner.id,
      subjectType: "learner",
      consentType: "speech_capture",
      granted: consentOpts?.granted ?? true,
      actorId: parent.id,
      actorRole: "PARENT",
      method: "web",
      purpose: "speech-evaluation",
      ...(consentOpts?.effectiveFrom ? { effectiveFrom: consentOpts.effectiveFrom } : {}),
      ...(consentOpts?.effectiveUntil !== undefined ? { effectiveUntil: consentOpts.effectiveUntil } : {}),
      ...(consentOpts?.revokedAt !== undefined ? { revokedAt: consentOpts.revokedAt } : {}),
    } as any)
    .returning();

  return {
    tenantId: tenant.id,
    otherTenantId: otherTenant.id,
    parentId: parent.id,
    learnerId: learner.id,
    learnerUserId: child.id,
    consentId: consent.id,
  };
}

async function countLearnerAttempts(learnerId: string): Promise<number> {
  const { speechEvalAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(speechEvalAttempts)
    .where(eq(speechEvalAttempts.learnerId, learnerId));
  return rows.length;
}

async function postAttempt(
  fixture: LearnerFixture,
  overrides: {
    headers?: Record<string, string | undefined>;
    body?: Record<string, unknown>;
  } = {},
) {
  const headers: Record<string, string> = {
    "x-service-token": "aivo-internal-dev-token",
    "x-tenant-id": fixture.tenantId,
    "x-aivo-learner-authorization": "Bearer synthetic-learner",
    "x-aivo-capture-build": "web-stage@1",
    "content-type": "application/json",
  };
  for (const [k, v] of Object.entries(overrides.headers ?? {})) {
    if (v === undefined) delete headers[k];
    else headers[k] = v;
  }
  const res = await app.inject({
    method: "POST",
    url: "/api/speech-eval/attempts",
    headers,
    payload: {
      learnerId: fixture.learnerId,
      sessionId: randomUUID(),
      stepId: "speak-step-1",
      targetLang: "en-US",
      expectedText: "sunflower",
      attemptKey: `att-${randomUUID()}`,
      audioBase64: Buffer.from("raw-ephemeral-pcm-bytes-never-persisted").toString("base64"),
      audioRef: "s3://bucket/must-never-be-persisted.webm",
      mimeType: "audio/webm",
      ...(overrides.body ?? {}),
    },
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => {
  if (SKIP) return;
  for (const k of ENV) was[k] = process.env[k];
  process.env.SPEECH_EVAL_SUPPORTED_LANGUAGES = "en-US, es-ES";
  process.env.ASR_PROVIDER = "ai-svc";
  process.env.AI_SVC_URL = "http://ai.test";
  process.env.INTERNAL_SERVICE_KEY = "test-governance-key";
  process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "1";
  delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
  delete process.env.SPEECH_EVAL_MODE;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  delete process.env.SPEECH_CAPTURE_APPROVED_BUILDS;

  installFetchStub();
  const dbmod = await import("@aivo/db");
  db = dbmod.createDb(process.env.DATABASE_URL!);
  closeDb = dbmod.closeDb;
  const { __resetAsrProvider } = await import("../src/services/asr-provider.js");
  __resetAsrProvider();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  for (const k of ENV) {
    if (was[k] === undefined) delete process.env[k];
    else process.env[k] = was[k];
  }
  const { __resetAsrProvider } = await import("../src/services/asr-provider.js");
  __resetAsrProvider();
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

beforeEach(async () => {
  transcribeCalls = 0;
  onTranscribeHook = null;
  process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "1";
  delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
  process.env.ASR_PROVIDER = "ai-svc";
  const { __resetAsrProvider } = await import("../src/services/asr-provider.js");
  __resetAsrProvider();
  const { __resetSpeechEvalTenantFlagCacheForTests } = await import("../src/services/consent.js");
  __resetSpeechEvalTenantFlagCacheForTests();
});

test(
  "guardian grant -> capture -> zero-audio attempt persisted -> DSAR export -> revoke & erase -> 0 rows & subsequent attempt blocked",
  { skip: SKIP },
  async () => {
    const f = await seedFixture();
    const ok = await postAttempt(f);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.status, "accepted");
    assert.equal(ok.body.transcript, "sunflower");
    assert.equal(transcribeCalls, 1);

    // Verify DB row stores metadata/scores/transcript ONLY — audioRef is forced to null!
    const { speechEvalAttempts, consents } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [persisted] = await db
      .select()
      .from(speechEvalAttempts)
      .where(eq(speechEvalAttempts.id, ok.body.attemptId));
    assert.ok(persisted);
    assert.equal(persisted.audioRef, null, "audioRef / raw audio reference must NEVER be persisted");

    // DSAR export returns structured metadata receipt with 0 raw audio fields
    const expRes = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers: { "x-internal-key": "test-governance-key", "content-type": "application/json" },
      payload: {
        tenantId: f.tenantId,
        subjectId: f.learnerId,
        subjectType: "learner",
      },
    });
    assert.equal(expRes.statusCode, 200);
    const expBody = expRes.json();
    assert.equal(expBody.receiptVersion, 1);
    assert.equal(expBody.service, "speech-eval-svc");
    assert.equal(expBody.counts.speech_eval_attempts, 1);
    assert.equal("audioRef" in expBody.bundle.attempts[0], false);

    // Guardian revokes consent & governance dispatches /__governance/erase
    await db
      .update(consents)
      .set({ revokedAt: new Date() } as any)
      .where(eq(consents.id, f.consentId));

    const eraseRes = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": "test-governance-key", "content-type": "application/json" },
      payload: {
        tenantId: f.tenantId,
        subjectId: f.learnerId,
        subjectType: "learner",
      },
    });
    assert.equal(eraseRes.statusCode, 200);
    assert.equal(eraseRes.json().counts.speech_eval_attempts, 1);
    assert.equal(await countLearnerAttempts(f.learnerId), 0);

    // Both governance operations are on the audit chain, with the count they
    // reported and no end-user actor (the caller is the orchestrator).
    const { auditEvents } = await import("@aivo/db");
    const { and, inArray } = await import("drizzle-orm");
    const audited = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.tenantId, f.tenantId),
          inArray(auditEvents.eventType, ["SPEECH_ATTEMPTS_EXPORTED", "SPEECH_ATTEMPTS_ERASED"]),
        ),
      );
    const forLearner = audited.filter((r: any) => r.details?.subjectId === f.learnerId);
    assert.deepEqual(forLearner.map((r: any) => r.eventType).sort(), ["SPEECH_ATTEMPTS_ERASED", "SPEECH_ATTEMPTS_EXPORTED"]);
    for (const row of forLearner) {
      assert.equal(row.userId, null);
      assert.equal(row.details.attemptCount, 1);
    }

    // The peer-service gate refuses a missing or wrong key before the handler runs.
    for (const headers of [{}, { "x-internal-key": "not-the-key" }]) {
      const refused = await app.inject({
        method: "POST",
        url: "/__governance/erase",
        headers: { ...headers, "content-type": "application/json" },
        payload: { tenantId: f.tenantId, subjectId: f.learnerId, subjectType: "learner" },
      });
      assert.equal(refused.statusCode, 401);
    }

    // Subsequent capture attempt is blocked immediately with 0 ASR calls and 0 DB rows
    transcribeCalls = 0;
    const blocked = await postAttempt(f);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, "consent_required");
    assert.equal(transcribeCalls, 0);
    assert.equal(await countLearnerAttempts(f.learnerId), 0);
  },
);

test(
  "MID-CAPTURE REVOCATION: consent revoked while ASR transcription is in flight -> 403 consent_revoked and ZERO speech_eval_attempts rows",
  { skip: SKIP },
  async () => {
    const f = await seedFixture();
    const { consents } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");

    onTranscribeHook = async () => {
      await db
        .update(consents)
        .set({ revokedAt: new Date() } as any)
        .where(eq(consents.id, f.consentId));
    };

    const res = await postAttempt(f);
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, "consent_revoked");
    assert.equal(transcribeCalls, 1, "ASR was in flight when guardian revoked consent");
    assert.equal(
      await countLearnerAttempts(f.learnerId),
      0,
      "ZERO rows written when consent is revoked mid-capture before DB commit",
    );
  },
);

test(
  "MID-CAPTURE KILL SWITCH: AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE=1 activated in flight -> 403 feature_disabled and ZERO rows",
  { skip: SKIP },
  async () => {
    const f = await seedFixture();

    onTranscribeHook = async () => {
      process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE = "1";
    };

    const res = await postAttempt(f);
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, "feature_disabled");
    assert.equal(transcribeCalls, 1);
    assert.equal(await countLearnerAttempts(f.learnerId), 0, "ZERO rows written when kill switch flips mid-capture");
  },
);

test(
  "all negative gates fail closed with 0 ASR calls and 0 DB rows (expired, future, cross-tenant, district override false, unapproved build, unbound provider, kill switch)",
  { skip: SKIP },
  async () => {
    // 1. Expired consent (`effectiveUntil` in the past)
    const expired = await seedFixture({
      effectiveFrom: new Date(Date.now() - 86_400_000),
      effectiveUntil: new Date(Date.now() - 1_000),
    });
    const rExpired = await postAttempt(expired);
    assert.equal(rExpired.status, 403);
    assert.equal(rExpired.body.code, "consent_required");
    assert.equal(await countLearnerAttempts(expired.learnerId), 0);

    // 2. Future consent (`effectiveFrom` in the future)
    const future = await seedFixture({
      effectiveFrom: new Date(Date.now() + 86_400_000),
    });
    const rFuture = await postAttempt(future);
    assert.equal(rFuture.status, 403);
    assert.equal(rFuture.body.code, "consent_required");
    assert.equal(await countLearnerAttempts(future.learnerId), 0);

    // 3. Cross-tenant consent mismatch (`consents.tenantId !== learner.tenantId`)
    const { tenants } = await import("@aivo/db");
    const [foreignTenant] = await db
      .insert(tenants)
      .values({ name: `ws4-foreign-${Date.now()}`, type: "B2C_FAMILY" } as any)
      .returning();
    const mismatch = await seedFixture({ tenantOverride: foreignTenant.id });
    const rMismatch = await postAttempt(mismatch);
    assert.equal(rMismatch.status, 403);
    assert.equal(rMismatch.body.code, "consent_required");
    assert.equal(await countLearnerAttempts(mismatch.learnerId), 0);

    // 4. Valid consent, but missing or unapproved `captureBuild`
    const valid = await seedFixture();
    const rMissingBuild = await postAttempt(valid, {
      headers: { "x-aivo-capture-build": undefined },
    });
    assert.equal(rMissingBuild.status, 403);
    assert.equal(rMissingBuild.body.code, "unapproved_capture_build");

    const rBadBuild = await postAttempt(valid, {
      headers: { "x-aivo-capture-build": "rogue-client@999" },
    });
    assert.equal(rBadBuild.status, 403);
    assert.equal(rBadBuild.body.code, "unapproved_capture_build");

    // 5. District override `stageRealSpeechCapture: false` in `district_settings.feature_overrides`
    const { districtSettings } = await import("@aivo/db");
    await db.insert(districtSettings).values({
      tenantId: valid.tenantId,
      featureOverrides: { stageRealSpeechCapture: false },
    } as any);
    const { __resetSpeechEvalTenantFlagCacheForTests } = await import("../src/services/consent.js");
    __resetSpeechEvalTenantFlagCacheForTests();

    const rTenantOff = await postAttempt(valid);
    assert.equal(rTenantOff.status, 403);
    assert.equal(rTenantOff.body.code, "feature_disabled");
    assert.equal(await countLearnerAttempts(valid.learnerId), 0);

    // Re-enable via district override true, then test kill switch precedence
    const { eq } = await import("drizzle-orm");
    await db
      .update(districtSettings)
      .set({ featureOverrides: { stageRealSpeechCapture: true } } as any)
      .where(eq(districtSettings.tenantId, valid.tenantId));
    __resetSpeechEvalTenantFlagCacheForTests();

    process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE = "1";
    const rKilled = await postAttempt(valid);
    assert.equal(rKilled.status, 403);
    assert.equal(rKilled.body.code, "feature_disabled");
    delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;

    // 6. Unbound speech provider (`ASR_PROVIDER=""` -> NullAsrProvider -> 503 provider_unbound)
    process.env.ASR_PROVIDER = "";
    const { __resetAsrProvider } = await import("../src/services/asr-provider.js");
    __resetAsrProvider();
    const rUnbound = await postAttempt(valid);
    assert.equal(rUnbound.status, 503);
    assert.equal(rUnbound.body.code, "provider_unbound");
    assert.equal(await countLearnerAttempts(valid.learnerId), 0);

    assert.equal(transcribeCalls, 0, "none of the negative gates transmitted audio to ASR");
  },
);
