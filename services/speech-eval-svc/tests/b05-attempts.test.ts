/**
 * B05 (frontend audit F05) — the speech-attempt contract against the real
 * routes + Postgres:
 *
 *   - no recorded speech_capture consent → 403 { code: "consent_required" };
 *   - an unsupported target language → status "unavailable" with
 *     participation-only evidence (never a fabricated score);
 *   - a duplicate attemptKey → ONE attempt (same attemptId, one row);
 *   - the evidence fields stay separate: participation, semantic and
 *     articulation each carry their own value (no folded "correct");
 *   - /capabilities?lang= reports capture support per language, and with
 *     learnerId folds the consent policy in (so the client hides the mic).
 *
 * The ASR provider is exercised through its real ai-svc HTTP contract with
 * a stubbed fetch — no live provider claims are made here.
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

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
  "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  "AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE",
] as const;
const was: Record<string, string | undefined> = {};
let transcribeCalls = 0;
let transcribeText = "hola";

function stubFetch() {
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/api/ai/transcribe")) {
      transcribeCalls++;
      return new Response(JSON.stringify({ transcript: transcribeText, duration_ms: 900 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return realFetch(url, init);
  }) as typeof fetch;
}

interface Seed { tenantId: string; learnerId: string; learnerNoConsentId: string }

async function seed(): Promise<Seed> {
  const { tenants, users, learners, consents } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b05-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "B05 Parent", email: `b05-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "B05 Learner", email: `b05-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B05 Learner" } as any).returning();
  const [child2] = await db.insert(users).values({ tenantId: t.id, name: "B05 NoConsent", email: `b05-n-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner2] = await db.insert(learners).values({ tenantId: t.id, userId: child2.id, parentId: parent.id, name: "B05 NoConsent" } as any).returning();
  await db.insert(consents).values({
    tenantId: t.id,
    subjectId: learner.id,
    subjectType: "learner",
    consentType: "speech_capture",
    granted: true,
    actorId: parent.id,
    actorRole: "PARENT",
    method: "web",
  } as any);
  return { tenantId: t.id, learnerId: learner.id, learnerNoConsentId: learner2.id };
}

async function attempt(s: Seed, body: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/speech-eval/attempts",
    headers: {
      "x-service-token": "aivo-internal-dev-token",
      "x-tenant-id": s.tenantId,
      "x-aivo-learner-authorization": "Bearer synthetic-learner",
      "x-aivo-capture-build": "web-stage@1",
      "content-type": "application/json",
    },
    payload: {
      learnerId: s.learnerId,
      sessionId: "11111111-1111-4111-8111-111111111111",
      stepId: "l6",
      targetLang: "es-ES",
      attemptKey: `k-${Math.random().toString(16).slice(2, 10)}`,
      audioBase64: Buffer.from("fake-audio-bytes").toString("base64"),
      mimeType: "audio/webm",
      ...body,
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
  process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "1";
  delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
  delete process.env.SPEECH_EVAL_MODE;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  stubFetch();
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

beforeEach(() => {
  transcribeCalls = 0;
  transcribeText = "hola";
});

test("no recorded speech consent → 403 consent_required (nothing evaluated, nothing stored)", { skip: SKIP }, async () => {
  const s = await seed();
  const res = await attempt(s, { learnerId: s.learnerNoConsentId });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.code, "consent_required");
  assert.equal(transcribeCalls, 0, "no audio left the service");
  const { speechEvalAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(speechEvalAttempts).where(eq(speechEvalAttempts.learnerId, s.learnerNoConsentId));
  assert.equal(rows.length, 0);
});

test("an unsupported language fails closed with 422 language_unsupported and 0 DB rows", { skip: SKIP }, async () => {
  const s = await seed();
  const attemptKey = `fr-${Date.now()}`;
  const res = await attempt(s, { targetLang: "fr-FR", attemptKey });
  assert.equal(res.status, 422, JSON.stringify(res.body));
  assert.equal(res.body.code, "language_unsupported");
  assert.equal(transcribeCalls, 0, "no provider call for an unevaluated language");
  const { speechEvalAttempts } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(speechEvalAttempts)
    .where(and(eq(speechEvalAttempts.learnerId, s.learnerId), eq(speechEvalAttempts.attemptKey, attemptKey)));
  assert.equal(rows.length, 0, "zero rows persisted on unsupported locale");
});

test("a duplicate attemptKey produces ONE attempt", { skip: SKIP }, async () => {
  const s = await seed();
  const key = `dup-${Date.now()}`;
  const first = await attempt(s, { attemptKey: key, expectedText: "hola" });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const callsAfterFirst = transcribeCalls;
  const second = await attempt(s, { attemptKey: key, expectedText: "hola" });
  assert.equal(second.body.attemptId, first.body.attemptId, "the same key names the same attempt");
  assert.equal(transcribeCalls, callsAfterFirst, "the replay re-ran nothing");
  const { speechEvalAttempts } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(speechEvalAttempts)
    .where(and(eq(speechEvalAttempts.learnerId, s.learnerId), eq(speechEvalAttempts.attemptKey, key)));
  assert.equal(rows.length, 1);
});

test("evidence keeps participation, semantic and articulation separate", { skip: SKIP }, async () => {
  const s = await seed();
  transcribeText = "hola";
  const match = await attempt(s, { expectedText: "hola" });
  assert.equal(match.status, 200, JSON.stringify(match.body));
  assert.equal(match.body.status, "accepted");
  assert.equal(match.body.evidence.participation, true);
  assert.equal(match.body.evidence.semantic.match, true);
  assert.ok(match.body.evidence.semantic.confidence > 0.9);
  assert.ok(match.body.evidence.articulation.score >= 90, "articulation carries its own score");
  assert.ok(match.body.evidence.articulation.model, "articulation names its (degraded-grade) model");
  assert.equal(match.body.transcript, "hola");
  assert.equal(match.body.provider, "ai-svc-transcribe");

  // A confident mismatch is still participation: semantic no, articulation low.
  transcribeText = "adios amigo";
  const mismatch = await attempt(s, { expectedText: "hola lingua" });
  assert.equal(mismatch.body.status, "accepted");
  assert.equal(mismatch.body.evidence.participation, true, "participation is never folded into correctness");
  assert.equal(mismatch.body.evidence.semantic.match, false);
  assert.ok(mismatch.body.evidence.articulation.score < 70);
});

test("capabilities reports per-language capture support and the learner's consent policy", { skip: SKIP }, async () => {
  const s = await seed();
  const unsupported = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities?lang=fr-FR" });
  assert.equal(unsupported.statusCode, 200);
  assert.equal(unsupported.json().capture.state, "unsupported");
  assert.equal(unsupported.json().capture.captureSupported, false);
  assert.ok(unsupported.json().capture.reasons.includes("language_unsupported"));

  const supported = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities?lang=es-ES" });
  assert.equal(supported.json().capture.captureSupported, true);

  const noConsent = await app.inject({
    method: "GET",
    url: `/api/speech-eval/capabilities?lang=es-ES&learnerId=${s.learnerNoConsentId}`,
    headers: { "x-service-token": "aivo-internal-dev-token", "x-tenant-id": s.tenantId },
  });
  assert.equal(noConsent.statusCode, 200);
  assert.equal(noConsent.json().capture.captureSupported, false, "the client hides the mic");
  assert.ok(noConsent.json().capture.reasons.includes("consent_required"));

  const consented = await app.inject({
    method: "GET",
    url: `/api/speech-eval/capabilities?lang=es-ES&learnerId=${s.learnerId}`,
    headers: { "x-service-token": "aivo-internal-dev-token", "x-tenant-id": s.tenantId },
  });
  assert.equal(consented.json().capture.captureSupported, true);

  const unauthenticated = await app.inject({
    method: "GET",
    url: `/api/speech-eval/capabilities?lang=es-ES&learnerId=${s.learnerId}`,
  });
  assert.equal(unauthenticated.statusCode, 401, "a learner's consent policy needs a caller identity");
});
