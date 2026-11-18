/**
 * B10 — the verifiable speech-attempt receipt:
 *
 *   - POST /attempts returns `receipt { version, receiptId, attemptId,
 *     digest }`, `binding { learnerId, sessionId, stepId, attemptKey,
 *     targetLang }`, `confidence` and `quality.flags` derived from the
 *     RECORDED attempt (an unsupported language → `language_unsupported`,
 *     an uncertain transcript → `low_confidence`);
 *   - the digest recomputes from the persisted row and changes when any
 *     bound field changes;
 *   - GET /internal/attempts/:id is service-only (bearer → 403
 *     internal_only), tenant-scoped (403 tenant_scope_mismatch), honest on
 *     unknown ids (404 attempt_not_found) and returns the same receipt.
 *
 * ASR is exercised through the real ai-svc HTTP contract with a stubbed
 * fetch. Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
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
  "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  "AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE",
] as const;
const was: Record<string, string | undefined> = {};
let transcribeText = "hola lingua";
let transcribeConfidence: number | undefined;

function stubFetch() {
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/api/ai/transcribe")) {
      return new Response(
        JSON.stringify({ transcript: transcribeText, duration_ms: 900, ...(transcribeConfidence !== undefined ? { confidence: transcribeConfidence } : {}) }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return realFetch(url, init);
  }) as typeof fetch;
}

interface Seed { tenantId: string; learnerId: string; otherTenantId: string }

async function seed(): Promise<Seed> {
  const { tenants, users, learners, consents } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b10-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `b10-other-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "B10 Parent", email: `b10-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "B10 Learner", email: `b10-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B10 Learner" } as any).returning();
  await db.insert(consents).values({
    tenantId: t.id, subjectId: learner.id, subjectType: "learner", consentType: "speech_capture",
    granted: true, actorId: parent.id, actorRole: "PARENT", method: "web",
  } as any);
  return { tenantId: t.id, learnerId: learner.id, otherTenantId: t2.id };
}

const SESSION = randomUUID();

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
      sessionId: SESSION,
      stepId: "l6",
      targetLang: "es-ES",
      expectedText: "hola lingua",
      attemptKey: `k-${Math.random().toString(16).slice(2, 10)}`,
      audioBase64: Buffer.from("fake-audio-bytes").toString("base64"),
      mimeType: "audio/webm",
      ...body,
    },
  });
  return { status: res.statusCode, body: res.json() };
}

async function lookup(attemptId: string, headers: Record<string, string>) {
  const res = await app.inject({ method: "GET", url: `/api/speech-eval/internal/attempts/${attemptId}`, headers });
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

test("B10: an accepted attempt carries a verifiable receipt, its binding, confidence and empty quality flags", { skip: SKIP }, async () => {
  const s = await seed();
  transcribeText = "hola lingua";
  transcribeConfidence = undefined;
  const r = await attempt(s, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, "accepted");
  assert.equal(r.body.receipt.version, "speech-attempt-receipt@v1");
  assert.equal(r.body.receipt.attemptId, r.body.attemptId);
  assert.match(r.body.receipt.digest, /^[0-9a-f]{64}$/);
  assert.deepEqual(r.body.binding, { learnerId: s.learnerId, sessionId: SESSION, stepId: "l6", attemptKey: r.body.binding.attemptKey, targetLang: "es-ES" });
  assert.equal(typeof r.body.confidence, "number");
  assert.deepEqual(r.body.quality, { flags: [] });

  // The digest is deterministic over the persisted row; changing any bound
  // field changes it (so a receipt cannot be moved to another step).
  const { speechEvalAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { attemptReceiptDigest } = await import("../src/routes/attempts.js");
  const [row] = await db.select().from(speechEvalAttempts).where(eq(speechEvalAttempts.id, r.body.attemptId));
  assert.equal(attemptReceiptDigest(row), r.body.receipt.digest);
  assert.notEqual(attemptReceiptDigest({ ...row, stepId: "l7" }), r.body.receipt.digest);
  assert.notEqual(attemptReceiptDigest({ ...row, transcript: "adios" }), r.body.receipt.digest);
  assert.notEqual(attemptReceiptDigest({ ...row, status: "uncertain" }), r.body.receipt.digest);

  // Replay on the same attemptKey → the same receipt.
  const again = await attempt(s, { attemptKey: r.body.binding.attemptKey });
  assert.equal(again.body.attemptId, r.body.attemptId);
  assert.equal(again.body.receipt.digest, r.body.receipt.digest);
});

test("B10: quality flags come from the recorded attempt — unsupported language fails closed (422), low ASR confidence marks low_confidence", { skip: SKIP }, async () => {
  const s = await seed();
  const fr = await attempt(s, { targetLang: "fr-FR" });
  assert.equal(fr.status, 422);
  assert.equal(fr.body.code, "language_unsupported");

  const { attemptQualityFlags } = await import("../src/routes/attempts.js");
  assert.deepEqual(
    attemptQualityFlags({
      status: "unavailable",
      transcript: null,
      provider: "none",
      evidence: { participation: true, semantic: null, articulation: null },
    }),
    ["language_unsupported"],
  );

  transcribeText = "hola";
  transcribeConfidence = 0.1; // below MIN_ASR_CONFIDENCE (0.4 default)
  const low = await attempt(s, {});
  transcribeConfidence = undefined;
  transcribeText = "hola lingua";
  assert.equal(low.status, 200);
  assert.equal(low.body.status, "uncertain");
  assert.deepEqual(low.body.quality.flags, ["low_confidence"]);
  assert.equal(low.body.evidence.semantic, null, "no semantic claim under low confidence");
});

test("B10: internal lookup is service-only, tenant-scoped and returns the same receipt; unknown ids are 404", { skip: SKIP }, async () => {
  const s = await seed();
  const r = await attempt(s, {});
  assert.equal(r.status, 200);
  const id = r.body.attemptId as string;

  const svc = { "x-service-token": "aivo-internal-dev-token", "x-tenant-id": s.tenantId };
  const ok = await lookup(id, svc);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.receipt.digest, r.body.receipt.digest);
  assert.deepEqual(ok.body.binding, r.body.binding);
  assert.equal(ok.body.transcript, r.body.transcript);

  const otherTenant = await lookup(id, { "x-service-token": "aivo-internal-dev-token", "x-tenant-id": s.otherTenantId });
  assert.equal(otherTenant.status, 403);
  assert.equal(otherTenant.body.code, "tenant_scope_mismatch");

  const noScope = await lookup(id, { "x-service-token": "aivo-internal-dev-token" });
  assert.equal(noScope.status, 403);
  assert.equal(noScope.body.code, "tenant_scope_missing");

  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const jwt = await signJWT({ sub: randomUUID(), tenantId: s.tenantId, role: "PARENT" });
  const human = await lookup(id, { authorization: `Bearer ${jwt}` });
  assert.equal(human.status, 403);
  assert.equal(human.body.code, "internal_only");

  const missing = await lookup(randomUUID(), svc);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, "attempt_not_found");
  const garbage = await lookup("not-a-uuid", svc);
  assert.equal(garbage.status, 404);

  const anon = await lookup(id, {});
  assert.equal(anon.status, 401);
});
