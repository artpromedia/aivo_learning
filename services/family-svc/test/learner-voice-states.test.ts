/**
 * B14 — LearnerVoice explicit states (contract learner-voice/v1, additive).
 *
 * The routes already answered `stale_version` (with `currentVersion` /
 * `retryable`), `idempotency_key_conflict`, `authorization_unavailable` and
 * `audience_unavailable`. This file pins what B14 adds so the mobile and web
 * LearnerVoice surfaces can render every state from the wire:
 *   - every share carries one typed `reviewState`
 *     (pending_review | acknowledged | routed_for_review | revoked);
 *   - the overview carries `supportCardRevision` and typed
 *     `expressionModes` (speech_transcript = requires_permission/microphone;
 *     adult_scribed = unavailable for a learner token, available adult-assisted);
 *   - a stale share (digest mismatch) answers `stale_version` with
 *     `retryable:true`, `recovery.preview_again` and the server's
 *     `currentDigest`;
 *   - a stale card revision answers `stale_version` with `currentVersion`,
 *     and the version advances by exactly one per accepted save.
 *
 * Pure cases run everywhere; DB cases skip without DATABASE_URL (and FAIL
 * under AIVO_REQUIRE_DB_CERTIFICATION=1 without one).
 */
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { expressionModeStates, shareReviewState } from "../src/routes/learner-voice.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_LEARNER_VOICE ??= "true";

test("shareReviewState: one typed state from status + ackStatus", () => {
  assert.equal(shareReviewState({ status: "active", ackStatus: "pending" }), "pending_review");
  assert.equal(shareReviewState({ status: "active", ackStatus: "acknowledged" }), "acknowledged");
  assert.equal(shareReviewState({ status: "active", ackStatus: "routed_for_review" }), "routed_for_review");
  assert.equal(shareReviewState({ status: "revoked", ackStatus: "pending" }), "revoked");
  assert.equal(shareReviewState({ status: "revoked", ackStatus: "acknowledged" }), "revoked", "revoked wins over any acknowledgement");
});

test("expressionModeStates: speech needs the device microphone; adult scribing is only available adult-assisted", () => {
  const learner = Object.fromEntries(expressionModeStates("learner").map((m) => [m.mode, m]));
  assert.equal(learner.text.state, "available");
  assert.equal(learner.selection.state, "available");
  assert.equal(learner.picture.state, "available");
  assert.equal(learner.aac_symbols.state, "available");
  assert.equal(learner.speech_transcript.state, "requires_permission");
  assert.equal(learner.speech_transcript.permission, "microphone");
  assert.equal(learner.speech_transcript.reason, "microphone_permission");
  assert.equal(learner.adult_scribed.state, "unavailable");
  assert.equal(learner.adult_scribed.reason, "adult_assisted_only");
  const adult = Object.fromEntries(expressionModeStates("adult_assisted").map((m) => [m.mode, m]));
  assert.equal(adult.adult_scribed.state, "available");
  for (const m of expressionModeStates("learner")) assert.equal(typeof m.retryable, "boolean");
});

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerVoiceRoutes } = await import("../src/routes/learner-voice.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerVoiceRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface World {
  tenantId: string;
  parent: { id: string; jwt: string };
  teacher: { id: string; jwt: string };
  learner: { id: string; userId: string; jwt: string };
}

async function seedWorld(db: any): Promise<World> {
  const s = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("b14-school"), type: "B2B_SCHOOL" } as any).returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(s.users)
      .values({ tenantId: tenant.id, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    return { id: u.id as string, jwt: await tokenFor({ sub: u.id, tenantId: tenant.id, role }) };
  };
  const parent = await mkUser("PARENT", "b14-parent");
  const teacher = await mkUser("TEACHER", "Mr Okafor");
  const learnerUser = await mkUser("LEARNER", "b14-learner");
  const [row] = await db
    .insert(s.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "B14 Learner", dateOfBirth: "2013-02-10" } as any)
    .returning();
  await db.insert(s.learnerParents).values({ tenantId: tenant.id, learnerId: row.id, userId: parent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE", acceptedAt: new Date() } as any);
  await db.insert(s.learnerTeachers).values({ tenantId: tenant.id, learnerId: row.id, teacherEmail: `${uniq("t")}@test.local`, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
  const jwt = await tokenFor({ sub: learnerUser.id, tenantId: tenant.id, role: "LEARNER", learnerId: row.id });
  return { tenantId: tenant.id, parent, teacher, learner: { id: row.id as string, userId: learnerUser.id, jwt } };
}

let W: World;
before(async () => {
  if (SKIP) return;
  const { db } = await bootstrap();
  W = await seedWorld(db);
});

async function call(method: string, url: string, jwt: string | null, payload?: unknown) {
  const { app } = await bootstrap();
  const res = await app.inject({ method, url, headers: jwt ? { authorization: `Bearer ${jwt}` } : {}, ...(payload !== undefined ? { payload } : {}) });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

const text = (value: string) => ({ mode: "text", value, symbolRefs: [] });

test("overview carries the card revision and typed expression modes; an empty card is revision 0", { skip: SKIP }, async () => {
  const overview = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  assert.equal(overview.status, 200);
  assert.equal(overview.body.supportCardRevision, 0);
  assert.equal(overview.body.supportCard, null);
  const modes = Object.fromEntries(overview.body.expressionModes.map((m: any) => [m.mode, m]));
  assert.equal(modes.speech_transcript.state, "requires_permission");
  assert.equal(modes.adult_scribed.state, "unavailable");
  assert.equal(modes.text.state, "available");
});

test("support card: each accepted save advances the revision by one; a stale writer gets stale_version{currentVersion, retryable}", { skip: SKIP }, async () => {
  const first = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "b14-card-1",
    expectedRevision: 0,
    strengths: [{ key: null, expression: text("Building things") }],
    preferences: [],
    usefulSupports: [],
    requests: [],
  });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.card.revision, 1);
  const second = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "b14-card-2",
    expectedRevision: 1,
    strengths: [{ key: null, expression: text("Building things") }, { key: null, expression: text("Drawing maps") }],
    preferences: [],
    usefulSupports: [],
    requests: [],
  });
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.equal(second.body.card.revision, 2, "version advanced by exactly one");
  const stale = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "b14-card-stale",
    expectedRevision: 1,
    strengths: [],
    preferences: [],
    usefulSupports: [],
    requests: [],
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_version");
  assert.equal(stale.body.error.currentVersion, 2);
  assert.equal(stale.body.error.retryable, true);
  const card = await call("GET", "/api/family/learner/voice/support-card", W.learner.jwt);
  assert.equal(card.body.currentRevision, 2, "the stale write changed nothing");
  const overview = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  assert.equal(overview.body.supportCardRevision, 2);
  // Same key, different body → idempotency_key_conflict (never a silent second write).
  const conflict = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "b14-card-2",
    expectedRevision: 2,
    strengths: [{ key: null, expression: text("Something else") }],
    preferences: [],
    usefulSupports: [],
    requests: [],
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, "idempotency_key_conflict");
});

test("shares: reviewState is pending_review until an adult acknowledges, then acknowledged; a revoked share says revoked", { skip: SKIP }, async () => {
  const card = await call("GET", "/api/family/learner/voice/support-card", W.learner.jwt);
  const revisionId = card.body.card.revisionId;
  const preview = await call("POST", "/api/family/learner/voice/shares/preview", W.learner.jwt, { subjectKind: "support_card", subjectId: revisionId, audience: "teachers" });
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.equal(preview.body.audienceAvailable, true);

  // A stale preview digest is a typed, retryable conflict that names the current digest.
  const staleShare = await call("POST", "/api/family/learner/voice/shares", W.learner.jwt, {
    clientRequestId: "b14-share-stale",
    subjectKind: "support_card",
    subjectId: revisionId,
    audience: "teachers",
    // Well-formed (64 hex) but not what the server would share now.
    previewDigest: "f".repeat(64),
  });
  assert.equal(staleShare.status, 409, JSON.stringify(staleShare.body));
  assert.equal(staleShare.body.error.code, "stale_version");
  assert.equal(staleShare.body.error.retryable, true);
  assert.deepEqual(staleShare.body.error.recovery, { action: "preview_again" });
  assert.equal(staleShare.body.currentDigest, preview.body.previewDigest);
  assert.equal(staleShare.body.audienceAvailable, true);

  const share = await call("POST", "/api/family/learner/voice/shares", W.learner.jwt, {
    clientRequestId: "b14-share-1",
    subjectKind: "support_card",
    subjectId: revisionId,
    audience: "teachers",
    previewDigest: preview.body.previewDigest,
  });
  assert.equal(share.status, 201, JSON.stringify(share.body));
  assert.equal(share.body.share.reviewState, "pending_review");

  const mine = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  const listed = mine.body.shares.find((x: any) => x.id === share.body.share.id);
  assert.equal(listed.reviewState, "pending_review");

  const inbox = await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt);
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.shares[0].reviewState, "pending_review");

  const ack = await call("POST", `/api/family/learners/${W.learner.id}/voice/shares/${share.body.share.id}/acknowledge`, W.teacher.jwt, { status: "acknowledged" });
  assert.equal(ack.status, 200);
  assert.equal(ack.body.share.reviewState, "acknowledged");
  const after = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  assert.equal(after.body.shares.find((x: any) => x.id === share.body.share.id).reviewState, "acknowledged");

  const revoked = await call("POST", `/api/family/learner/voice/shares/${share.body.share.id}/revoke`, W.learner.jwt);
  assert.equal(revoked.status, 200);
  assert.equal(revoked.body.share.reviewState, "revoked");

  // A second share routed for review reports routed_for_review.
  const preview2 = await call("POST", "/api/family/learner/voice/shares/preview", W.learner.jwt, { subjectKind: "support_card", subjectId: revisionId, audience: "teachers" });
  const share2 = await call("POST", "/api/family/learner/voice/shares", W.learner.jwt, {
    clientRequestId: "b14-share-2",
    subjectKind: "support_card",
    subjectId: revisionId,
    audience: "teachers",
    previewDigest: preview2.body.previewDigest,
  });
  assert.equal(share2.status, 201, JSON.stringify(share2.body));
  const routed = await call("POST", `/api/family/learners/${W.learner.id}/voice/shares/${share2.body.share.id}/acknowledge`, W.teacher.jwt, { status: "routed_for_review" });
  assert.equal(routed.status, 200, JSON.stringify(routed.body));
  assert.equal(routed.body.share.reviewState, "routed_for_review");
});
