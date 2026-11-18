import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/lib/boot-env.js";
import {
  defaultMediaStorage,
  localMediaStorage,
  quarantineMediaStorageKey,
  setMediaStorageForTests,
} from "../src/services/projects/media-storage.js";
import {
  defaultExplainerMediaStorage,
  setExplainerMediaStorageForTests,
} from "../src/services/explainer-media-storage.js";
import { mintMediaLinkToken, verifyMediaLinkToken } from "../src/services/projects/sharing.js";
import { rescanQuarantinedProjectMediaOnce } from "../src/services/projects/quarantine-rescan.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("quarantine-png-fixture")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("quarantine-jpeg-fixture")]);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

test("production media stores refuse local-disk fallback when S3 buckets are missing", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevProjBucket = process.env.PROJECT_MEDIA_S3_BUCKET;
  const prevExpBucket = process.env.EXPLAINER_MEDIA_S3_BUCKET;
  setMediaStorageForTests(null);
  setExplainerMediaStorageForTests(null);
  try {
    process.env.NODE_ENV = "production";
    delete process.env.PROJECT_MEDIA_S3_BUCKET;
    delete process.env.EXPLAINER_MEDIA_S3_BUCKET;
    assert.throws(() => defaultMediaStorage(), /PROJECT_MEDIA_S3_BUCKET is required in production/);
    assert.throws(() => defaultExplainerMediaStorage(), /EXPLAINER_MEDIA_S3_BUCKET is required in production/);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevProjBucket === undefined) delete process.env.PROJECT_MEDIA_S3_BUCKET;
    else process.env.PROJECT_MEDIA_S3_BUCKET = prevProjBucket;
    if (prevExpBucket === undefined) delete process.env.EXPLAINER_MEDIA_S3_BUCKET;
    else process.env.EXPLAINER_MEDIA_S3_BUCKET = prevExpBucket;
    setMediaStorageForTests(null);
    setExplainerMediaStorageForTests(null);
  }
});

test("bootEnvContract validates S3 bucket names, offline Ed25519 keys, and portfolio HMAC key ring", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const privPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const pubPem = publicKey.export({ type: "spki", format: "pem" }).toString();

  const badProblems = assertBootEnv(bootEnvContract, {
    env: {
      DATABASE_URL: "postgres://learning:pw@db:5432/learning",
      PROJECT_MEDIA_S3_BUCKET: "INVALID_UPPERCASE_BUCKET",
      AIVO_OFFLINE_MANIFEST_SIGNING_KEY: "not-a-pem-key",
      AIVO_PORTFOLIO_LINK_SIGNING_KEY: "too-short",
      AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS: "short-prev-key",
    } as NodeJS.ProcessEnv,
    nodeEnv: "production",
    collect: true,
  });
  assert.equal(badProblems.length, 4, JSON.stringify(badProblems));

  const okProblems = assertBootEnv(bootEnvContract, {
    env: {
      DATABASE_URL: "postgres://learning:pw@db:5432/learning",
      PROJECT_MEDIA_S3_BUCKET: "aivo-prod-project-media",
      EXPLAINER_MEDIA_S3_BUCKET: "aivo-prod-explainer-media",
      AIVO_OFFLINE_MANIFEST_SIGNING_KEY: privPem,
      AIVO_OFFLINE_MANIFEST_KEY_ID: "offline-2026-q4",
      AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS: JSON.stringify([{ keyId: "offline-2026-q3", publicKeyPem: pubPem }]),
      AIVO_PORTFOLIO_LINK_SIGNING_KEY: "current-portfolio-signing-key-32chars-minimum!!",
      AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS: "previous-portfolio-signing-key-32chars-minimum!!,older-portfolio-signing-key-32chars-minimum!!",
    } as NodeJS.ProcessEnv,
    nodeEnv: "production",
    collect: true,
  });
  assert.deepEqual(okProblems, []);
});

test("portfolio link HMAC key ring verifies rotated previous keys while signing new links with current key", () => {
  const prevPrimary = process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY;
  const prevLegacy = process.env.AIVO_PORTFOLIO_LINK_KEY;
  const prevRing = process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
  const keyV1 = "portfolio-hmac-signing-key-version-1-secret-value";
  const keyV2 = "portfolio-hmac-signing-key-version-2-secret-value";
  const shareId = randomUUID();
  const mediaId = randomUUID();
  const viewerId = randomUUID();
  const now = new Date("2026-11-17T12:00:00Z");

  try {
    delete process.env.AIVO_PORTFOLIO_LINK_KEY;
    process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY = keyV1;
    delete process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
    const tokenFromV1 = mintMediaLinkToken(shareId, mediaId, viewerId, now)!;
    assert.ok(tokenFromV1);
    assert.equal(verifyMediaLinkToken(tokenFromV1.token, shareId, mediaId, viewerId, now), "valid");

    // Rotate primary key to V2 while keeping V1 in AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS
    process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY = keyV2;
    process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS = ` ${keyV1} `;

    // Unexpired V1 link stays valid during key rotation
    assert.equal(verifyMediaLinkToken(tokenFromV1.token, shareId, mediaId, viewerId, now), "valid");
    // Expired V1 link still fails with expired
    const afterTtl = new Date(now.getTime() + 60 * 60_000);
    assert.equal(verifyMediaLinkToken(tokenFromV1.token, shareId, mediaId, viewerId, afterTtl), "expired");

    // Newly minted token uses V2 and remains valid after V1 is retired from previous keys
    const tokenFromV2 = mintMediaLinkToken(shareId, mediaId, viewerId, now)!;
    delete process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
    assert.equal(verifyMediaLinkToken(tokenFromV2.token, shareId, mediaId, viewerId, now), "valid");
    assert.equal(verifyMediaLinkToken(tokenFromV1.token, shareId, mediaId, viewerId, now), "invalid");
  } finally {
    if (prevPrimary === undefined) delete process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY;
    else process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY = prevPrimary;
    if (prevLegacy === undefined) delete process.env.AIVO_PORTFOLIO_LINK_KEY;
    else process.env.AIVO_PORTFOLIO_LINK_KEY = prevLegacy;
    if (prevRing === undefined) delete process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
    else process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS = prevRing;
  }
});

let app: any;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let mediaDir = "";
let storage: ReturnType<typeof localMediaStorage>;
let scanVerdict: any = { status: "clean" };
let signJWT: any;
let s: any;
let drizzle: any;

before(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  s = await import("@aivo/db");
  drizzle = await import("drizzle-orm");
  const provisioned = await s.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  mediaDir = await mkdtemp(join(tmpdir(), "proj-media-hardening-"));
  storage = localMediaStorage(mediaDir);
  const scanner = { scan: async () => scanVerdict };
  const Fastify = (await import("fastify")).default;
  app = Fastify({ logger: false });
  const { registerHealthRoutes } = await import("../src/routes/health.js");
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerProjectRoutes } = await import("../src/routes/projects.js");
  const { registerPortfolioRoutes } = await import("../src/routes/portfolio.js");
  registerHealthRoutes(app, db);
  registerAuthHook(app);
  registerProjectRoutes(app, db, { storage, scanner });
  registerPortfolioRoutes(app, db, { storage });
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  await teardown?.();
  if (mediaDir) await rm(mediaDir, { recursive: true, force: true });
});

test("GET /ready exposes safe boolean capability readiness without leaking secret or bucket values, and quarantine/infected/rescan/ready-only rules hold end-to-end", { skip: SKIP }, async () => {
  const secretSigningValue = "super-secret-portfolio-key-never-appear-in-ready-output-9999";
  const secretBucketName = "aivo-secret-bucket-name-never-leak";
  const prevKey = process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY;
  const prevPrevKeys = process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
  const prevBucket = process.env.PROJECT_MEDIA_S3_BUCKET;
  try {
    process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY = secretSigningValue;
    process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS = "older-secret-portfolio-key-never-appear-in-ready-output-1111";
    process.env.PROJECT_MEDIA_S3_BUCKET = secretBucketName;

    const readyRes = await app.inject({ method: "GET", url: "/ready" });
    assert.equal(readyRes.statusCode, 200);
    const readyBody = readyRes.json();
    assert.equal(readyBody.status, "ready");
    assert.equal(readyBody.database, true);
    assert.equal(readyBody.capabilities.projectMediaS3Configured, true);
    assert.equal(readyBody.capabilities.portfolioLinkSigningConfigured, true);
    assert.equal(readyBody.capabilities.portfolioKeyRotationActive, true);
    const rawJson = JSON.stringify(readyBody);
    assert.ok(!rawJson.includes(secretSigningValue), "must never leak signing secret");
    assert.ok(!rawJson.includes(secretBucketName), "must never leak bucket name");
  } finally {
    if (prevKey === undefined) delete process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY;
    else process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY = prevKey;
    if (prevPrevKeys === undefined) delete process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS;
    else process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS = prevPrevKeys;
    if (prevBucket === undefined) delete process.env.PROJECT_MEDIA_S3_BUCKET;
    else process.env.PROJECT_MEDIA_S3_BUCKET = prevBucket;
  }

  // Seed synthetic family + teacher
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(s.tenants).values({ name: `pmh-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(s.users).values({ tenantId: tenant.id, name: "Parent", email: `pmh-p-${stamp}@test.local`, role: "PARENT" }).returning();
  const [child] = await db.insert(s.users).values({ tenantId: tenant.id, name: "Learner", email: `pmh-l-${stamp}@test.local`, role: "LEARNER" }).returning();
  const [teacher] = await db.insert(s.users).values({ tenantId: tenant.id, name: "Teacher", email: `pmh-t-${stamp}@test.local`, role: "TEACHER" }).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Learner", gradeLevel: "7" }).returning();
  await db.insert(s.learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" });

  const learnerT = await signJWT({ sub: child.id, tenantId: tenant.id, role: "LEARNER" });
  const parentT = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
  const teacherT = await signJWT({ sub: teacher.id, tenantId: tenant.id, role: "TEACHER" });

  const createProj = await app.inject({
    method: "POST",
    url: `/api/learning/learners/${learner.id}/projects`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: { clientRequestId: randomUUID(), templateKey: "science-cell-guide" },
  });
  assert.equal(createProj.statusCode, 201);
  const projectId = createProj.json().project.id;

  // 1. Infected first-attempt upload: bytes never land on primary key AND quarantine bytes are deleted + queued
  scanVerdict = { status: "infected", signature: "Eicar-Test-Signature" };
  const infectedIntent = await app.inject({
    method: "POST",
    url: `/api/learning/projects/${projectId}/media/intents`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: { uploadKey: randomUUID(), kind: "photo", mime: "image/png", bytes: PNG.length, sha256: sha(PNG) },
  });
  assert.equal(infectedIntent.statusCode, 201);
  const infectedId = infectedIntent.json().media.id;
  const [infectedBefore] = await db.select().from(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, infectedId));
  const infectedPut = await app.inject({
    method: "PUT",
    url: `/api/learning/media/${infectedId}/content`,
    headers: { authorization: `Bearer ${learnerT}`, "content-type": "application/octet-stream" },
    payload: PNG,
  });
  assert.equal(infectedPut.statusCode, 422);
  const [infectedAfter] = await db.select().from(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, infectedId));
  assert.equal(infectedAfter.status, "rejected");
  assert.equal(infectedAfter.rejectionReason, "malware_detected");
  assert.equal(await storage.get(infectedBefore.storageKey), null, "primary key never holds infected bytes");
  assert.equal(await storage.get(quarantineMediaStorageKey(infectedBefore.storageKey)), null, "quarantine bytes deleted on infected verdict");
  const infectedTasks = await db
    .select()
    .from(s.learnerMediaDeletionTasks)
    .where(drizzle.eq(s.learnerMediaDeletionTasks.storageKey, quarantineMediaStorageKey(infectedBefore.storageKey)));
  assert.equal(infectedTasks.length, 1, "deletion task queued even on first-attempt infected upload");

  // 2. Scanner unavailable -> held in quarantine ONLY -> excluded from GET /projects/:projectId -> rescanned & promoted on ClamAV recovery
  scanVerdict = { status: "unavailable", reason: "scanner_unavailable" };
  const heldIntent = await app.inject({
    method: "POST",
    url: `/api/learning/projects/${projectId}/media/intents`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: { uploadKey: randomUUID(), kind: "photo", mime: "image/jpeg", bytes: JPEG.length, sha256: sha(JPEG) },
  });
  const heldId = heldIntent.json().media.id;
  const heldPut = await app.inject({
    method: "PUT",
    url: `/api/learning/media/${heldId}/content`,
    headers: { authorization: `Bearer ${learnerT}`, "content-type": "application/octet-stream" },
    payload: JPEG,
  });
  assert.equal(heldPut.statusCode, 202);
  const [heldRow] = await db.select().from(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, heldId));
  assert.equal(await storage.get(heldRow.storageKey), null, "unscanned bytes must NOT sit at primary key");
  assert.ok((await storage.get(quarantineMediaStorageKey(heldRow.storageKey)))?.equals(JPEG), "unscanned bytes sit under quarantine/ prefix");

  const projectWhileHeld = await app.inject({
    method: "GET",
    url: `/api/learning/projects/${projectId}`,
    headers: { authorization: `Bearer ${learnerT}` },
  });
  assert.equal(projectWhileHeld.statusCode, 200);
  assert.deepEqual(projectWhileHeld.json().media, [], "GET /projects/:projectId exposes ONLY ready media");

  // ClamAV recovers -> rescan sweep promotes quarantine object to primary key and deletes quarantine copy
  scanVerdict = { status: "clean" };
  const sweepStats = await rescanQuarantinedProjectMediaOnce(db, storage, { scan: async () => scanVerdict });
  assert.ok(sweepStats.promoted >= 1);
  assert.equal(await storage.get(quarantineMediaStorageKey(heldRow.storageKey)), null, "quarantine copy removed after promotion");
  assert.ok((await storage.get(heldRow.storageKey))?.equals(JPEG), "promoted bytes now at primary key");

  const projectAfterPromote = await app.inject({
    method: "GET",
    url: `/api/learning/projects/${projectId}`,
    headers: { authorization: `Bearer ${learnerT}` },
  });
  assert.deepEqual(projectAfterPromote.json().media.map((m: any) => m.id), [heldId]);

  // 3. Attach ready media to artifact revision + portfolio entry, then delete media:
  //    feedback refuses with 409 media_not_ready and portfolio export omits non-ready/deleted media
  const artRes = await app.inject({
    method: "POST",
    url: `/api/learning/projects/${projectId}/artifacts`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: { clientRequestId: randomUUID(), kind: "mixed", title: "Cell diagram" },
  });
  const artifactId = artRes.json().artifact.id;
  const revRes = await app.inject({
    method: "POST",
    url: `/api/learning/artifacts/${artifactId}/revisions`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: {
      clientRevisionId: randomUUID(),
      baseRevisionId: null,
      content: { blocks: [{ id: "m1", type: "media", mediaId: heldId }] },
      mediaIds: [heldId],
      deviceId: "tablet-1",
    },
  });
  assert.equal(revRes.statusCode, 201);
  const revisionId = revRes.json().revision.id;

  const entryRes = await app.inject({
    method: "POST",
    url: `/api/learning/learners/${learner.id}/portfolio/entries`,
    headers: { authorization: `Bearer ${learnerT}` },
    payload: { clientRequestId: randomUUID(), artifactId, revisionId, title: "Cell diagram" },
  });
  assert.equal(entryRes.statusCode, 201);

  // Delete the media item -> now status='deleted'
  const delRes = await app.inject({
    method: "DELETE",
    url: `/api/learning/media/${heldId}`,
    headers: { authorization: `Bearer ${learnerT}` },
  });
  assert.equal(delRes.statusCode, 200);

  const fbOnDeletedMedia = await app.inject({
    method: "POST",
    url: `/api/learning/artifacts/${artifactId}/feedback`,
    headers: { authorization: `Bearer ${teacherT}` },
    payload: { clientRequestId: randomUUID(), revisionId, body: "Nice diagram!" },
  });
  assert.equal(fbOnDeletedMedia.statusCode, 409);
  assert.equal(fbOnDeletedMedia.json().error.code, "media_not_ready");

  const exportRes = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${learner.id}/portfolio/export`,
    headers: { authorization: `Bearer ${parentT}` },
  });
  assert.equal(exportRes.statusCode, 200);
  assert.deepEqual(exportRes.json().entries[0].media, [], "portfolio export excludes non-ready/deleted media");
});
