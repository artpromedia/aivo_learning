import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { ClipGateCheck, ClipGateReceipt } from "@aivo/aivo-intelligence-contracts";
import {
  closeDb,
  createDb,
  getGeneratedClipAsset,
  reserveVideoGenerationBudget,
  retireGeneratedClipAsset,
  storeGeneratedClipAsset,
  type Database,
} from "@aivo/db";
import { buildGeneratedClipCacheKey } from "@aivo/lesson-media-render";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { lessonExplainerMode } from "../src/services/lesson-explainer.js";

const SKIP = dbSuiteSkip();
let db: Database;
let secondWorker: Database;

before(() => {
  if (SKIP) return;
  db = createDb(process.env.DATABASE_URL!);
  secondWorker = createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (!SKIP) await Promise.all([closeDb(db), closeDb(secondWorker)]);
});

function clipIdentity(contentScope = "global") {
  return {
    contentScope,
    ...buildGeneratedClipCacheKey({
      objectiveCode: "MATH.4.NF.A.2",
      deliveryLevel: "grade_4",
      locale: "en",
      scriptDerivedPrompt: `Two geometric bars on a light canvas ${randomUUID()}`,
      modelSlug: "wan-video",
    }),
  };
}

function approvedClip() {
  const pass: ClipGateCheck = { passed: true, checker: "fixture", modelRef: null, modelDigest: null, reasonCodes: [] };
  const gateReceipt: ClipGateReceipt = {
    clipId: randomUUID(),
    frameSafety: pass,
    depiction: pass,
    onScreenText: pass,
    photosensitivity: pass,
    visionReview: pass,
    c2paManifestDigest: null,
    passed: true,
  };
  return {
    storageKey: `clip-assets/${gateReceipt.clipId}.mp4`,
    checksum: "sha256:" + "b".repeat(64),
    durationMs: 5_000,
    gateReceipt,
  };
}

test("generated-clip mode resolves to deterministic video while aivo-video is held", () => {
  const env = { AIVO_LESSON_EXPLAINER_MODE: "deterministic_plus_generated_clips" };
  assert.equal(lessonExplainerMode(env), "deterministic_plus_generated_clips");
  assert.equal(lessonExplainerMode({ ...env, AIVO_MODEL_KILL_SWITCH: "aivo-video" }), "deterministic_video");
});

test("separate producers share one durable clip and tenant-private clips stay scoped", { skip: SKIP }, async () => {
  const key = clipIdentity(`tenant:${randomUUID()}`);
  const candidates = [approvedClip(), approvedClip()];
  const results = await Promise.all([
    storeGeneratedClipAsset(db, key, candidates[0]!),
    storeGeneratedClipAsset(secondWorker, key, candidates[1]!),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  const winner = candidates[results.indexOf(true)]!;
  const cached = await getGeneratedClipAsset(secondWorker, key);
  assert.equal(cached?.storageKey, winner.storageKey);
  assert.deepEqual(cached?.gateReceipt, winner.gateReceipt);
  assert.equal(await getGeneratedClipAsset(db, { ...key, contentScope: "global" }), null);
  assert.equal(await getGeneratedClipAsset(db, { ...key, contentScope: `tenant:${randomUUID()}` }), null);
  assert.equal(await getGeneratedClipAsset(db, { ...key, deliveryLevel: "grade_3" }), null);
});

test("a missing or failed gate cannot publish an asset", { skip: SKIP }, async () => {
  const clip = approvedClip();
  const key = clipIdentity();
  const { photosensitivity, ...incompleteReceipt } = clip.gateReceipt;
  assert.equal(await storeGeneratedClipAsset(db, key, { ...clip, gateReceipt: incompleteReceipt }), false);
  assert.equal(await storeGeneratedClipAsset(db, key, {
    ...clip,
    gateReceipt: { ...clip.gateReceipt, photosensitivity: { ...photosensitivity, passed: false } },
  }), false);
  assert.equal(await getGeneratedClipAsset(secondWorker, key), null);
});

test("retirement survives another worker's attempt to republish the clip", { skip: SKIP }, async () => {
  const key = clipIdentity();
  assert.equal(await storeGeneratedClipAsset(db, key, approvedClip()), true);
  assert.equal(await retireGeneratedClipAsset(db, key, "withdrawn"), true);
  assert.equal(await retireGeneratedClipAsset(secondWorker, key, "already withdrawn"), false);
  assert.equal(await storeGeneratedClipAsset(secondWorker, key, approvedClip()), false);
  assert.equal(await getGeneratedClipAsset(secondWorker, key), null);
});

test("concurrent workers cannot exceed the tenant's exact daily budget", { skip: SKIP }, async () => {
  const now = new Date("2026-12-05T23:59:59Z");
  const tenantId = randomUUID();
  const args = { tenantId, estimatedCostUsd: 0.07, dailyCapUsd: 0.21, now };
  const attempts = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    reserveVideoGenerationBudget(i % 2 ? db : secondWorker, args)));
  const successfulSpend = attempts.filter(({ allowed }) => allowed).map(({ spentUsd }) => spentUsd).sort();
  assert.deepEqual(successfulSpend, [0.07, 0.14, 0.21]);
  const denied = await reserveVideoGenerationBudget(secondWorker, args);
  assert.deepEqual(denied, {
    tenantId,
    day: "2026-12-05",
    allowed: false,
    reason: "clip_budget_exceeded",
    spentUsd: 0.21,
    dailyCapUsd: 0.21,
    remainingUsd: 0,
  });
  assert.equal((await reserveVideoGenerationBudget(db, { ...args, tenantId: randomUUID() })).spentUsd, 0.07);
  const followingDay = await reserveVideoGenerationBudget(db, { ...args, now: new Date("2026-12-06T00:00:00Z") });
  assert.equal(followingDay.day, "2026-12-06");
  assert.equal(followingDay.spentUsd, 0.07);
});

test("an over-budget first shot and invalid monetary amounts cannot consume the ledger", { skip: SKIP }, async () => {
  const args = { tenantId: randomUUID(), estimatedCostUsd: 0.15, dailyCapUsd: 0.1 };
  const denied = await reserveVideoGenerationBudget(db, args);
  assert.equal(denied.allowed, false);
  assert.equal(denied.spentUsd, 0);
  await assert.rejects(reserveVideoGenerationBudget(db, { ...args, estimatedCostUsd: Infinity }), RangeError);
  await assert.rejects(reserveVideoGenerationBudget(db, { ...args, dailyCapUsd: Number.NaN }), RangeError);
  assert.equal((await reserveVideoGenerationBudget(db, { ...args, estimatedCostUsd: 0.1 })).spentUsd, 0.1);
});
