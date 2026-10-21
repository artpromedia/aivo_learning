/**
 * E4 — Download for later, end to end on a REAL Postgres.
 *
 *   A13 package completeness: a declared access mode without its asset keeps
 *       the package `incomplete` (missing listed) and approval refuses; an
 *       unreviewed package cannot be approved; a version is immutable; on the
 *       device an interrupted download (missing asset), a hash mismatch and
 *       insufficient storage never show Ready; Range requests resume.
 *   A14 complete offline session: grant → ready → offline progress +
 *       completion-ready ops → reconcile → the same ops replay as duplicates
 *       (one accepted effect) → the EXISTING completion route re-grades
 *       against the server-held keys → evidence validated; a replayed
 *       completion is a replay, not a second credit.
 *   A15 offline changes: recall while away → contact says recalled + stop and
 *       preserve; reconcile preserves work; completion is saved, not scored;
 *       a guardian whose relationship ended is no longer authorized; expiry;
 *       clock rollback is reported.
 *   A16 account isolation: another account on the same device sees and
 *       fetches nothing of the first account's (account_mismatch / 404);
 *       a different device is refused.
 *   Manifest integrity: Ed25519 signature verifies with the published key and
 *       fails when tampered. Flag off refuses new grants; contact/reconcile
 *       keep working so queued work is never stranded.
 *
 * Skipped without DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "false";
process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import { computeContentVersion, computeObservationEvidenceHash } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const NONCE = crypto.randomBytes(4).toString("hex");
const SERVICE = { "x-service-token": "test-internal-token", "x-internal-service": "content-tooling" };

let db: any;
let teardown: (() => Promise<void>) | null = null;
let app: any;
let schema: any;
let security: any;
let reconcileModule: any;
let signing: any;

before(async () => {
  if (SKIP) return;
  security = await import("@aivo/security");
  await security.initKeys();
  schema = await import("@aivo/db");
  ({ db, teardown } = await schema.provisionTestDatabase());
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerSessionRoutes } = await import("../src/routes/sessions.js");
  const { registerOfflinePackageRoutes } = await import("../src/routes/offline-packages.js");
  reconcileModule = await import("../src/services/offline/reconcile.js");
  signing = await import("../src/services/offline/signing.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerSessionRoutes(app, db);
  registerOfflinePackageRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

function beats(tag: string) {
  return [
    {
      id: `teach-${tag}`,
      type: "teach",
      narration: "Cells are the building blocks of every living thing.",
      surface: { id: `s-teach-${tag}`, type: "voice_response", prompt: "Say one thing about cells.", accessibility: { altText: "Speak about cells", keyboardAlternative: true, reduceMotionSafe: true } },
    },
    {
      id: "check-1",
      type: "interaction",
      narration: "Which part holds the instructions?",
      surface: {
        id: "s-check-1",
        type: "choice_grid",
        prompt: "Which part of the cell holds its instructions?",
        accessibility: { altText: "Choose the part that holds the instructions", keyboardAlternative: true, reduceMotionSafe: true },
        choices: [
          { id: "a", label: "nucleus", correct: true },
          { id: "b", label: "cell wall", correct: false },
        ],
        gradingKey: { kind: "recall_cloze", rubricVersion: "recall-cloze/1" },
      },
    },
  ];
}

const AUDIO = Buffer.from(`fake-narration-audio-${NONCE}`.repeat(20));

function packageBody(key: string, overrides: Record<string, unknown> = {}) {
  return {
    packageKey: key,
    version: 1,
    title: "Plant and animal cells",
    subjectKey: "science",
    objectiveRefs: [{ ref: "MS-LS1-2", label: "Cells have parts that do different jobs" }],
    languages: ["en"],
    accessModes: ["standard", "read_aloud"],
    supportedInteractions: ["choice", "tap"],
    localFeedback: "practice_only",
    stagePlan: { title: "Cells", objective: "Name the parts of a cell", beats: beats(key) },
    assets: [{ assetId: "narration-en", kind: "audio", mime: "audio/mp4", required: true, servesAccessModes: ["read_aloud"], language: "en", contentBase64: AUDIO.toString("base64") }],
    validDays: 14,
    maxOfflineHours: 72,
    reviewStatus: "reviewed",
    ...overrides,
  };
}

async function call(method: string, url: string, headers: Record<string, string>, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { "content-type": "application/json", ...headers }, payload: payload === undefined ? undefined : JSON.stringify(payload) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.rawPayload;
  }
  return { status: res.statusCode, body, headers: res.headers, raw: res.rawPayload as Buffer };
}
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

interface Family {
  tenantId: string;
  learnerId: string;
  learnerToken: string;
  parentToken: string;
  coParentId: string;
  coParentToken: string;
  siblingToken: string;
  otherTenantParentToken: string;
}

let fam = 0;
async function seedFamily(): Promise<Family> {
  fam += 1;
  const stamp = `${NONCE}-${fam}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db.insert(schema.tenants).values({ name: `e4-${stamp}`, type: "B2C_FAMILY" }).returning();
  const tenantId = tenant.id;
  const mkUser = async (role: string, label: string) =>
    (await db.insert(schema.users).values({ tenantId, name: `E4 ${label}`, email: `e4-${label}-${stamp}@test.local`, role }).returning())[0];
  const parent = await mkUser("PARENT", "parent");
  const coParent = await mkUser("PARENT", "coparent");
  const child = await mkUser("LEARNER", "learner");
  const siblingUser = await mkUser("LEARNER", "sibling");
  const [learner] = await db.insert(schema.learners).values({ tenantId, userId: child.id, parentId: parent.id, name: "E4 Learner", gradeLevel: "7" }).returning();
  await db.insert(schema.learners).values({ tenantId, userId: siblingUser.id, parentId: parent.id, name: "E4 Sibling", gradeLevel: "4" });
  await db.insert(schema.learnerParents).values({ tenantId, learnerId: learner.id, userId: coParent.id, status: "ACCEPTED", source: "family_invitation" });
  await db.insert(schema.brainStates).values({
    tenantId,
    learnerId: learner.id,
    masteryLevels: { science: 40 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "7" },
    approvalStatus: "approved",
    version: 1,
  });
  const [otherTenant] = await db.insert(schema.tenants).values({ name: `e4-other-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [otherParent] = await db.insert(schema.users).values({ tenantId: otherTenant.id, name: "Other", email: `e4-other-${stamp}@test.local`, role: "PARENT" }).returning();
  return {
    tenantId,
    learnerId: learner.id,
    learnerToken: await security.signJWT({ sub: child.id, tenantId, role: "LEARNER" }),
    parentToken: await security.signJWT({ sub: parent.id, tenantId, role: "PARENT" }),
    coParentId: coParent.id,
    coParentToken: await security.signJWT({ sub: coParent.id, tenantId, role: "PARENT" }),
    siblingToken: await security.signJWT({ sub: siblingUser.id, tenantId, role: "LEARNER" }),
    otherTenantParentToken: await security.signJWT({ sub: otherParent.id, tenantId: otherTenant.id, role: "PARENT" }),
  };
}

async function approvedPackage(tag: string, overrides: Record<string, unknown> = {}) {
  const created = await call("POST", "/api/learning/offline/packages", SERVICE, packageBody(`e4-${tag}-${NONCE}`, overrides));
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const approved = await call("POST", `/api/learning/offline/packages/${created.body.package.packageId}/approve`, SERVICE, {});
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.package.status, "approved");
  return approved.body.package;
}

async function issue(f: Family, token: string, pkgId: string, deviceId: string, extra: Record<string, unknown> = {}) {
  return call("POST", "/api/learning/offline/grants", bearer(token), { clientRequestId: `req-${crypto.randomUUID()}`, learnerId: f.learnerId, packageId: pkgId, deviceId, platform: "android", ...extra });
}

async function fetchAll(token: string, manifest: any, deviceId: string) {
  const verified = [];
  for (const asset of manifest.assets) {
    const res = await call("GET", `/api/learning/offline/grants/${manifest.grantId}/assets/${asset.assetId}`, { ...bearer(token), "x-aivo-device-id": deviceId });
    assert.equal(res.status, 200, `asset ${asset.assetId}: ${res.status}`);
    verified.push({ assetId: asset.assetId, sha256: crypto.createHash("sha256").update(res.raw).digest("hex"), bytes: res.raw.length });
  }
  return verified;
}

/** Move a grant (and its served session) into the past: issued `issuedHoursAgo`, valid until `notAfterHoursAgo`. */
async function backdate(manifest: any, issuedHoursAgo: number, notAfterHoursAgo: number): Promise<Date> {
  const issuedAt = new Date(Date.now() - issuedHoursAgo * 3_600_000);
  await db
    .update(schema.offlinePackageGrants)
    .set({ issuedAt, notAfter: new Date(Date.now() - notAfterHoursAgo * 3_600_000) })
    .where(eq(schema.offlinePackageGrants.id, manifest.grantId));
  await db.update(schema.lessonSessions).set({ startedAt: issuedAt }).where(eq(schema.lessonSessions.id, manifest.lessonSessionId));
  return issuedAt;
}

function observation(sessionId: string, contentVersion: string, startedAt: Date, attemptId: string, responseKey = "a") {
  const base = {
    contractVersion: "2",
    attemptId,
    sessionId,
    contentVersion,
    curriculumVersionId: null,
    timings: { startedAt: startedAt.toISOString(), completedAt: new Date(startedAt.getTime() + 30_000).toISOString(), activeMs: 25_000 },
    observations: [{ itemId: "check-1", responseKind: "choice", responseKey, correct: responseKey === "a", responseMs: 6_000, capturedAt: new Date(startedAt.getTime() + 20_000).toISOString() }],
  };
  return { ...base, evidenceHash: computeObservationEvidenceHash(base as never) };
}

test("A13 package completeness: missing accessible asset, unreviewed content, immutability, device readiness, Range resume", { skip: SKIP }, async () => {
  const key = `e4-a13-${NONCE}`;
  const incomplete = await call("POST", "/api/learning/offline/packages", SERVICE, packageBody(key, { assets: [] }));
  assert.equal(incomplete.status, 201, JSON.stringify(incomplete.body));
  assert.equal(incomplete.body.package.status, "incomplete");
  assert.deepEqual(incomplete.body.package.readinessMissing, ["access_asset:read_aloud:en"]);
  const refused = await call("POST", `/api/learning/offline/packages/${incomplete.body.package.packageId}/approve`, SERVICE, {});
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, "package_incomplete");
  assert.deepEqual(refused.body.missing, ["access_asset:read_aloud:en"]);

  // Same version, different body → immutable; identical body → replay.
  const changed = await call("POST", "/api/learning/offline/packages", SERVICE, packageBody(key, { assets: [], title: "Changed" }));
  assert.equal(changed.status, 409);
  assert.equal(changed.body.error.code, "package_version_immutable");
  const same = await call("POST", "/api/learning/offline/packages", SERVICE, packageBody(key, { assets: [] }));
  assert.equal(same.status, 200);
  assert.equal(same.body.replayed, true);

  // Unreviewed content cannot be approved even when its assets are complete.
  const draft = await call("POST", "/api/learning/offline/packages", SERVICE, packageBody(`e4-a13d-${NONCE}`, { reviewStatus: "draft_pending_review" }));
  assert.equal(draft.body.package.status, "draft");
  const draftApprove = await call("POST", `/api/learning/offline/packages/${draft.body.package.packageId}/approve`, SERVICE, {});
  assert.equal(draftApprove.status, 409);
  assert.deepEqual(draftApprove.body.missing, ["content_review"]);

  // Only tooling/operators author the catalog.
  const f = await seedFamily();
  const parentAuthor = await call("POST", "/api/learning/offline/packages", bearer(f.parentToken), packageBody(`e4-x-${NONCE}`));
  assert.equal(parentAuthor.status, 403);

  const pkg = await approvedPackage("a13ok");
  assert.equal(pkg.assets.length, 2);
  assert.equal(pkg.assets[0].assetId, "lesson");
  assert.ok(!JSON.stringify(pkg).includes('"correct"'), "keys never reach the catalog view");

  // Storage insufficient at issue.
  const tooSmall = await issue(f, f.learnerToken, pkg.packageId, `dev-a13-${NONCE}`, { freeBytes: 10 });
  assert.equal(tooSmall.status, 409);
  assert.equal(tooSmall.body.error.code, "storage_insufficient");

  const deviceId = `dev-a13-${NONCE}`;
  const granted = await issue(f, f.learnerToken, pkg.packageId, deviceId);
  assert.equal(granted.status, 201, JSON.stringify(granted.body));
  const manifest = granted.body.manifest;
  assert.equal(granted.body.grant.status, "issued");
  const lessonBytes = await call("GET", `/api/learning/offline/grants/${manifest.grantId}/assets/lesson`, { ...bearer(f.learnerToken), "x-aivo-device-id": deviceId });
  assert.ok(!lessonBytes.raw.toString("utf8").includes('"correct"'), "the device copy holds no answer keys");

  // Interrupted download: the narration never arrived.
  const lessonAsset = manifest.assets.find((a: any) => a.assetId === "lesson");
  const partial = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/ready`, bearer(f.learnerToken), {
    deviceId,
    verified: [{ assetId: "lesson", sha256: lessonAsset.sha256, bytes: lessonAsset.bytes }],
  });
  assert.equal(partial.status, 200);
  assert.equal(partial.body.ready, false);
  assert.deepEqual(partial.body.missing, ["narration-en"]);
  // Corrupt file.
  const mismatch = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/ready`, bearer(f.learnerToken), {
    deviceId,
    verified: [
      { assetId: "lesson", sha256: lessonAsset.sha256, bytes: lessonAsset.bytes },
      { assetId: "narration-en", sha256: "0".repeat(64), bytes: AUDIO.length },
    ],
  });
  assert.equal(mismatch.body.ready, false);
  assert.deepEqual(mismatch.body.mismatched, ["narration-en"]);
  // Storage exhausted mid-download.
  const full = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/ready`, bearer(f.learnerToken), {
    deviceId,
    verified: [{ assetId: "lesson", sha256: lessonAsset.sha256, bytes: lessonAsset.bytes }],
    freeBytes: 5,
  });
  assert.equal(full.body.storage, "insufficient");
  const [stillIssued] = await db.select().from(schema.offlinePackageGrants).where(eq(schema.offlinePackageGrants.id, manifest.grantId));
  assert.equal(stillIssued.status, "issued", "never Ready before every requirement is satisfied");

  // Range resume: first 10 bytes, then the rest, equal the published digest.
  const audioAsset = manifest.assets.find((a: any) => a.assetId === "narration-en");
  const url = `/api/learning/offline/grants/${manifest.grantId}/assets/narration-en`;
  const head = await call("GET", url, { ...bearer(f.learnerToken), "x-aivo-device-id": deviceId, range: "bytes=0-9" });
  assert.equal(head.status, 206);
  assert.equal(head.headers["content-range"], `bytes 0-9/${AUDIO.length}`);
  const tail = await call("GET", url, { ...bearer(f.learnerToken), "x-aivo-device-id": deviceId, range: "bytes=10-" });
  assert.equal(tail.status, 206);
  const whole = Buffer.concat([head.raw, tail.raw]);
  assert.equal(crypto.createHash("sha256").update(whole).digest("hex"), audioAsset.sha256);
  assert.equal(head.headers["x-content-sha256"], audioAsset.sha256);
  assert.equal(head.headers["cache-control"], "private, no-store");
  const badRange = await call("GET", url, { ...bearer(f.learnerToken), "x-aivo-device-id": deviceId, range: `bytes=${AUDIO.length + 5}-` });
  assert.equal(badRange.status, 416);

  const verified = await fetchAll(f.learnerToken, manifest, deviceId);
  const ready = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/ready`, bearer(f.learnerToken), { deviceId, verified, freeBytes: 10_000_000 });
  assert.equal(ready.body.ready, true, JSON.stringify(ready.body));
  assert.equal(ready.body.status, "ready");
});

test("A14 complete offline session: one accepted effect per op, evidence pending until the existing validator accepts it", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const pkg = await approvedPackage("a14");
  const deviceId = `dev-a14-${NONCE}`;
  const granted = await issue(f, f.learnerToken, pkg.packageId, deviceId);
  assert.equal(granted.status, 201, JSON.stringify(granted.body));
  const manifest = granted.body.manifest;
  // Idempotent issue: the same request id replays the same grant.
  const replayIssue = await call("POST", "/api/learning/offline/grants", bearer(f.learnerToken), {
    clientRequestId: "fixed-request-a14",
    learnerId: f.learnerId,
    packageId: pkg.packageId,
    deviceId,
    platform: "android",
  });
  assert.equal(replayIssue.status, 200, "a live grant for the same device+package is returned, not duplicated");
  assert.equal(replayIssue.body.manifest.grantId, manifest.grantId);

  const verified = await fetchAll(f.learnerToken, manifest, deviceId);
  assert.equal((await call("POST", `/api/learning/offline/grants/${manifest.grantId}/ready`, bearer(f.learnerToken), { deviceId, verified })).body.ready, true);

  const [served] = await db.select().from(schema.lessonSessions).where(eq(schema.lessonSessions.id, manifest.lessonSessionId));
  assert.equal(served.deliveryMode, "offline_package");
  assert.equal(manifest.contentVersion, computeContentVersion(served.sessionData.stagePlan.beats));

  // Offline: app restarts, learner works; on reconnect the device contacts first.
  const contact = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/contact`, bearer(f.learnerToken), {
    deviceId,
    deviceNow: new Date().toISOString(),
    lastServerTime: manifest.serverTime,
    monotonicElapsedSinceContactMs: 2 * 3_600_000,
  });
  assert.equal(contact.status, 200);
  assert.deepEqual(contact.body.actions, ["continue"]);
  assert.equal(contact.body.evidenceState, "pending_validation");

  const ops = [
    { opId: "p-1", kind: "progress", payload: { cursor: "check-1" }, monotonicElapsedMs: 60_000 },
    { opId: "fb-1", kind: "practice_feedback_viewed", payload: { itemIds: ["teach"] } },
    { opId: "c-1", kind: "completion_ready", payload: {} },
    { opId: "r-1", kind: "reflection", payload: { tried: "drew it" } },
  ];
  const first = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), { deviceId, ops });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const byOp = Object.fromEntries(first.body.results.map((r: any) => [r.opId, r]));
  assert.equal(byOp["p-1"].disposition, "accepted");
  assert.equal(byOp["fb-1"].disposition, "accepted");
  assert.equal(byOp["c-1"].disposition, "accepted");
  assert.equal(byOp["c-1"].evidenceState, "pending_validation");
  assert.equal(byOp["c-1"].result.completion.sessionId, manifest.lessonSessionId);
  assert.equal(byOp["r-1"].disposition, "invalid");
  assert.equal(byOp["r-1"].reason, "owner_route_required");

  // Replay after a lost response: every op is a duplicate, nothing new lands.
  const second = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), { deviceId, ops });
  assert.deepEqual(second.body.results.map((r: any) => r.disposition), ["duplicate", "duplicate", "duplicate", "duplicate"]);
  const rows = await db.select().from(schema.offlineReconciliationOps).where(eq(schema.offlineReconciliationOps.grantId, manifest.grantId));
  assert.equal(rows.length, 4, "each operation recorded once");
  // Reusing an op id for different work is refused for that op only.
  const reused = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), {
    deviceId,
    ops: [{ opId: "p-1", kind: "progress", payload: { cursor: "other" } }],
  });
  assert.equal(reused.body.results[0].disposition, "invalid");
  assert.equal(reused.body.results[0].reason, "idempotency_key_conflict");
  const tooMany = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), {
    deviceId,
    ops: Array.from({ length: 201 }, (_, i) => ({ opId: `x-${i}`, kind: "progress", payload: {} })),
  });
  assert.equal(tooMany.status, 413);

  // Artifact step through the E2 owner's writer (injected test double).
  const calls: any[] = [];
  reconcileModule.setArtifactRevisionWriterForTests(async (_db: unknown, input: any) => {
    calls.push(input);
    return input.baseRevisionId === "stale"
      ? { disposition: "conflict", reason: "base_revision_not_head", revision: { id: "rev-conflict" }, artifact: { status: "conflicted", headRevisionId: "rev-head" } }
      : { disposition: "saved", revision: { id: "rev-new" }, artifact: { headRevisionId: "rev-new" } };
  });
  try {
    const art = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), {
      deviceId,
      ops: [
        { opId: "a-1", kind: "artifact_revision", payload: { artifactId: crypto.randomUUID(), clientRevisionId: "cr-1", baseRevisionId: null, content: { blocks: [{ id: "b1", type: "text", text: "Nucleus" }] } } },
        { opId: "a-2", kind: "artifact_revision", payload: { artifactId: crypto.randomUUID(), clientRevisionId: "cr-2", baseRevisionId: "stale", content: { blocks: [] } } },
      ],
    });
    assert.equal(art.body.results[0].disposition, "accepted");
    assert.equal(art.body.results[0].result.revisionId, "rev-new");
    assert.equal(art.body.results[1].disposition, "conflict", "both versions preserved by the owner");
    assert.equal(calls[0].authorKind, "learner");
    assert.equal(calls[0].learnerId, f.learnerId);
  } finally {
    reconcileModule.setArtifactRevisionWriterForTests(undefined);
  }

  // The EXISTING completion route re-grades against the server-held keys.
  const body = observation(manifest.lessonSessionId, manifest.contentVersion, new Date(new Date(manifest.issuedAt).getTime() + 1000), `attempt-a14-${NONCE}`);
  const completed = await call("POST", `/api/learning/sessions/${manifest.lessonSessionId}/complete`, bearer(f.learnerToken), { beatsCompleted: 2, beatsTotal: 2, ...body });
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.equal(completed.body.offline.evidenceState, "validated");
  assert.equal(completed.body.observation.verifiedItems, 1);
  const [after] = await db.select().from(schema.lessonSessions).where(eq(schema.lessonSessions.id, manifest.lessonSessionId));
  assert.equal(after.status, "COMPLETED");
  assert.equal(after.sessionData.completionObservation.offline.evidenceState, "validated");
  assert.ok(after.durationSeconds <= 60, `offline duration comes from the observation span, not download time: ${after.durationSeconds}`);

  const replay = await call("POST", `/api/learning/sessions/${manifest.lessonSessionId}/complete`, bearer(f.learnerToken), { beatsCompleted: 2, beatsTotal: 2, ...body });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.observation.replay, true, "a replayed completion is acknowledged, never re-credited");
  assert.equal(replay.body.offline.evidenceState, "validated");
  const view = await call("GET", `/api/learning/offline/grants/${manifest.grantId}`, bearer(f.parentToken));
  assert.equal(view.status, 200);
  assert.equal(view.body.grant.evidenceState, "validated");
});

test("A15 offline changes: recall, relationship ended, expiry and clock rollback keep work but never accept ineligible scoring", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const pkg = await approvedPackage("a15");
  const deviceId = `dev-a15-${NONCE}`;
  const granted = await issue(f, f.learnerToken, pkg.packageId, deviceId);
  const manifest = granted.body.manifest;

  // Recalled while the device was away.
  const recall = await call("POST", `/api/learning/offline/packages/${pkg.packageId}/recall`, SERVICE, { reason: "answer key under review" });
  assert.equal(recall.status, 200);
  assert.equal(recall.body.grantsRecalled, 1);
  const contact = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/contact`, bearer(f.learnerToken), { deviceId, deviceNow: new Date().toISOString(), lastServerTime: manifest.serverTime, monotonicElapsedSinceContactMs: 0 });
  assert.equal(contact.body.status, "recalled");
  assert.ok(contact.body.actions.includes("stop_activity_preserve_work"));
  const rec = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.learnerToken), {
    deviceId,
    ops: [
      { opId: "p-1", kind: "progress", payload: { cursor: "check-1", answers: ["a"] } },
      { opId: "c-1", kind: "completion_ready", payload: {} },
    ],
  });
  assert.equal(rec.body.results[0].disposition, "preserved_unscored");
  assert.deepEqual(rec.body.results[0].result.preserved, { cursor: "check-1", answers: ["a"] }, "the child's work is kept for review");
  assert.equal(rec.body.results[1].result.completion.evidenceState, "saved_not_scored");
  assert.equal(rec.body.results[1].result.completion.allowed, true, "posting completion still saves the work");
  const body = observation(manifest.lessonSessionId, manifest.contentVersion, new Date(new Date(manifest.issuedAt).getTime() + 1000), `attempt-a15-${NONCE}`);
  const completed = await call("POST", `/api/learning/sessions/${manifest.lessonSessionId}/complete`, bearer(f.learnerToken), body);
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.equal(completed.body.offline.evidenceState, "saved_not_scored");
  assert.equal(completed.body.offline.reason, "package_recalled");
  assert.equal(completed.body.observation.masteryDerived, false, "no scoring evidence from a recalled package");
  const batches = await db
    .select()
    .from(schema.adaptiveEventOutbox)
    .where(and(eq(schema.adaptiveEventOutbox.aggregateId, manifest.lessonSessionId), eq(schema.adaptiveEventOutbox.eventType, "learning.mastery_observation_batch")));
  assert.equal(batches.length, 0);
  // A recalled package can no longer be fetched.
  const fetchRecalled = await call("GET", `/api/learning/offline/grants/${manifest.grantId}/assets/lesson`, bearer(f.learnerToken));
  assert.equal(fetchRecalled.status, 409);

  // Guardian on their own device: relationship ends while away.
  const pkg2 = await approvedPackage("a15b");
  const coDevice = `dev-a15co-${NONCE}`;
  const coGrant = await issue(f, f.coParentToken, pkg2.packageId, coDevice);
  assert.equal(coGrant.status, 201, JSON.stringify(coGrant.body));
  await db.update(schema.learnerParents).set({ status: "REVOKED" }).where(eq(schema.learnerParents.userId, f.coParentId));
  const coContact = await call("POST", `/api/learning/offline/grants/${coGrant.body.manifest.grantId}/contact`, bearer(f.coParentToken), { deviceId: coDevice });
  assert.equal(coContact.status, 200);
  assert.equal(coContact.body.status, "revoked");
  assert.ok(coContact.body.reasons.includes("account_relationship_ended"));
  assert.ok(coContact.body.actions.includes("remove_download"));
  const coRec = await call("POST", `/api/learning/offline/grants/${coGrant.body.manifest.grantId}/reconcile`, bearer(f.coParentToken), {
    deviceId: coDevice,
    ops: [
      { opId: "p-1", kind: "progress", payload: { cursor: "teach" } },
      { opId: "a-1", kind: "artifact_revision", payload: { artifactId: crypto.randomUUID(), clientRevisionId: "c", baseRevisionId: null, content: { blocks: [] } } },
    ],
  });
  assert.equal(coRec.body.results[0].disposition, "preserved_unscored");
  assert.equal(coRec.body.results[1].disposition, "rejected_ineligible");
  assert.ok(coRec.body.results[1].result.preserved);

  // Expired: past not_after → expired + renew; offline window and rollback reported.
  const pkg3 = await approvedPackage("a15c");
  const d3 = `dev-a15c-${NONCE}`;
  const g3 = (await issue(f, f.learnerToken, pkg3.packageId, d3)).body.manifest;
  const rollback = await call("POST", `/api/learning/offline/grants/${g3.grantId}/contact`, bearer(f.learnerToken), {
    deviceId: d3,
    deviceNow: new Date(Date.parse(g3.serverTime) - 3 * 86_400_000).toISOString(),
    lastServerTime: g3.serverTime,
    monotonicElapsedSinceContactMs: 0,
  });
  assert.deepEqual(rollback.body.validity, { valid: false, reason: "clock_rollback" });
  assert.ok(rollback.body.actions.includes("correct_device_clock"));
  const window = await call("POST", `/api/learning/offline/grants/${g3.grantId}/contact`, bearer(f.learnerToken), {
    deviceId: d3,
    deviceNow: new Date().toISOString(),
    lastServerTime: g3.serverTime,
    monotonicElapsedSinceContactMs: 80 * 3_600_000,
  });
  assert.deepEqual(window.body.validity, { valid: false, reason: "offline_window_exceeded" });
  // Downloaded 3 hours ago, valid until 1 hour ago; the work was done 2h59m ago.
  const issued3 = await backdate(g3, 3, 1);
  const expired = await call("POST", `/api/learning/offline/grants/${g3.grantId}/contact`, bearer(f.learnerToken), { deviceId: d3 });
  assert.equal(expired.body.status, "expired");
  assert.ok(expired.body.actions.includes("renew_download"));
  // Work done INSIDE the window still validates when it arrives within the offline allowance.
  const inWindow = observation(g3.lessonSessionId, g3.contentVersion, new Date(issued3.getTime() + 1000), `attempt-a15c-${NONCE}`);
  const late = await call("POST", `/api/learning/sessions/${g3.lessonSessionId}/complete`, bearer(f.learnerToken), inWindow);
  assert.equal(late.status, 200, JSON.stringify(late.body));
  assert.equal(late.body.offline.evidenceState, "validated");

  // Work stamped AFTER not_after (device kept going past expiry) is saved, not scored.
  const pkg5 = await approvedPackage("a15e");
  const g5 = (await issue(f, f.learnerToken, pkg5.packageId, `dev-a15e-${NONCE}`)).body.manifest;
  const issued5 = await backdate(g5, 2, 1.99);
  const afterExpiry = observation(g5.lessonSessionId, g5.contentVersion, new Date(issued5.getTime() + 60_000), `attempt-a15e-${NONCE}`);
  const overdue = await call("POST", `/api/learning/sessions/${g5.lessonSessionId}/complete`, bearer(f.learnerToken), afterExpiry);
  assert.equal(overdue.status, 200, JSON.stringify(overdue.body));
  assert.equal(overdue.body.offline.evidenceState, "saved_not_scored");
  assert.equal(overdue.body.offline.reason, "completed_after_validity");

  // Beyond the policy: arrives after not_after + the 72h continuous offline allowance.
  const pkg4 = await approvedPackage("a15d");
  const g4 = (await issue(f, f.learnerToken, pkg4.packageId, `dev-a15d-${NONCE}`)).body.manifest;
  const issued4 = await backdate(g4, 80, 74);
  const tooLate = await call("POST", `/api/learning/sessions/${g4.lessonSessionId}/complete`, bearer(f.learnerToken), observation(g4.lessonSessionId, g4.contentVersion, new Date(issued4.getTime() + 1000), `attempt-a15d-${NONCE}`));
  assert.equal(tooLate.status, 200, JSON.stringify(tooLate.body));
  assert.equal(tooLate.body.offline.evidenceState, "saved_not_scored");
  assert.equal(tooLate.body.offline.reason, "expired_beyond_policy");
});

test("A16 account isolation and device binding", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const pkg = await approvedPackage("a16");
  const deviceId = `dev-a16-${NONCE}`;
  const granted = await issue(f, f.learnerToken, pkg.packageId, deviceId);
  const manifest = granted.body.manifest;

  // Another account signs in on the SAME device: sees none of it.
  const siblingList = await call("GET", `/api/learning/offline/grants?deviceId=${deviceId}`, bearer(f.siblingToken));
  assert.equal(siblingList.status, 200);
  assert.deepEqual(siblingList.body.grants, []);
  const own = await call("GET", `/api/learning/offline/grants?deviceId=${deviceId}`, bearer(f.learnerToken));
  assert.equal(own.body.grants.length, 1);
  const siblingFetch = await call("GET", `/api/learning/offline/grants/${manifest.grantId}/assets/lesson`, bearer(f.siblingToken));
  assert.equal(siblingFetch.status, 404, "an unrelated learner learns nothing");
  const siblingReconcile = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.siblingToken), { deviceId, ops: [{ opId: "x", kind: "progress", payload: {} }] });
  assert.equal(siblingReconcile.status, 404);
  // A related adult on another account cannot replay the learner's queue.
  const parentFetch = await call("GET", `/api/learning/offline/grants/${manifest.grantId}/assets/lesson`, bearer(f.parentToken));
  assert.equal(parentFetch.status, 403);
  assert.equal(parentFetch.body.error.code, "account_mismatch");
  const parentReconcile = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/reconcile`, bearer(f.parentToken), { deviceId, ops: [] });
  assert.equal(parentReconcile.status, 403);
  // Cross-tenant: nothing.
  const foreign = await call("GET", `/api/learning/offline/grants/${manifest.grantId}`, bearer(f.otherTenantParentToken));
  assert.equal(foreign.status, 404);
  const foreignCatalog = await call("GET", `/api/learning/offline/catalog?learnerId=${f.learnerId}`, bearer(f.otherTenantParentToken));
  assert.equal(foreignCatalog.status, 404);
  // Different device id.
  const otherDevice = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/contact`, bearer(f.learnerToken), { deviceId: `dev-other-${NONCE}` });
  assert.equal(otherDevice.status, 403);
  assert.equal(otherDevice.body.error.code, "device_mismatch");
  // An erased / unknown grant tells the device to remove and preserve.
  const gone = await call("POST", `/api/learning/offline/grants/${crypto.randomUUID()}/contact`, bearer(f.learnerToken), { deviceId });
  assert.equal(gone.status, 404);
  assert.equal(gone.body.error.recovery.action, "remove_download_preserve_work");
  // The guardian may revoke the learner's download; the device learns on contact.
  const revoked = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/revoke`, bearer(f.parentToken), {});
  assert.equal(revoked.status, 200);
  assert.equal(revoked.body.grant.status, "revoked");
  const after = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/contact`, bearer(f.learnerToken), { deviceId });
  assert.equal(after.body.status, "revoked");
  assert.ok(after.body.actions.includes("remove_download"));
  const removed = await call("POST", `/api/learning/offline/grants/${manifest.grantId}/remove`, bearer(f.learnerToken), { deviceId });
  assert.equal(removed.body.grant.status, "removed");
});

test("manifest signature verifies with the published key and fails when tampered; catalog is honest about platforms", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const pkg = await approvedPackage("sig");
  const granted = await issue(f, f.parentToken, pkg.packageId, `dev-sig-${NONCE}`);
  assert.equal(granted.status, 201, JSON.stringify(granted.body));
  const manifest = granted.body.manifest;
  const keys = await call("GET", "/api/learning/offline/manifest-keys", bearer(f.learnerToken));
  assert.equal(keys.status, 200);
  assert.equal(keys.body.keys[0].algorithm, "Ed25519");
  assert.equal(signing.verifyManifestSignature(manifest, keys.body.keys), true);
  // Devices verify with the raw 32-byte key (see tests/fixtures/offline-manifest-signature-vector.json).
  const published = keys.body.keys.find((k: any) => manifest.signature.startsWith(`ed25519:${k.keyId}:`));
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(published.publicKeyRaw, "base64")]);
  const { signature: sig, ...unsigned } = manifest;
  assert.equal(
    crypto.verify(null, Buffer.from(signing.canonicalJson(unsigned), "utf8"), crypto.createPublicKey({ key: spki, format: "der", type: "spki" }), Buffer.from(sig.split(":")[2], "base64")),
    true,
  );
  assert.equal(signing.verifyManifestSignature({ ...manifest, notAfter: new Date(Date.now() + 365 * 86_400_000).toISOString() }, keys.body.keys), false);
  assert.equal(signing.verifyManifestSignature({ ...manifest, learnerId: crypto.randomUUID() }, keys.body.keys), false);
  assert.ok(!JSON.stringify(manifest).includes('"correct"'));

  const catalog = await call("GET", `/api/learning/offline/catalog?learnerId=${f.learnerId}`, bearer(f.learnerToken));
  assert.equal(catalog.status, 200);
  assert.ok(catalog.body.packages.some((p: any) => p.packageId === pkg.packageId));
  assert.equal(catalog.body.platforms.web.support, "limited");
  assert.ok(catalog.body.platforms.web.reasons.includes("browser_storage_may_be_evicted"));
  assert.equal(catalog.body.platforms.ios.support, "supported");
  assert.ok(catalog.body.packages[0].notAvailableOffline.includes("open_ended_generation"));
  assert.equal(catalog.body.limits.remoteErasure, "not_possible_while_disconnected");
});

test("flag off refuses new downloads but keeps contact and reconciliation working", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const pkg = await approvedPackage("flag");
  const deviceId = `dev-flag-${NONCE}`;
  const granted = await issue(f, f.learnerToken, pkg.packageId, deviceId);
  process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "false";
  try {
    const refused = await issue(f, f.learnerToken, pkg.packageId, `dev-flag2-${NONCE}`);
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error.code, "feature_disabled");
    const catalog = await call("GET", `/api/learning/offline/catalog?learnerId=${f.learnerId}`, bearer(f.learnerToken));
    assert.equal(catalog.status, 503);
    const contact = await call("POST", `/api/learning/offline/grants/${granted.body.manifest.grantId}/contact`, bearer(f.learnerToken), { deviceId });
    assert.equal(contact.status, 200);
    const rec = await call("POST", `/api/learning/offline/grants/${granted.body.manifest.grantId}/reconcile`, bearer(f.learnerToken), { deviceId, ops: [{ opId: "p", kind: "progress", payload: { cursor: 1 } }] });
    assert.equal(rec.status, 200);
    assert.equal(rec.body.results[0].disposition, "accepted");
  } finally {
    process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";
  }
});
