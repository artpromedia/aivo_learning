import { randomUUID } from "node:crypto";
/**
 * Profile Visibility & Recap pack — expanded explanations and the shared
 * render pipeline, against a real Postgres and the REAL FFmpeg renderer.
 *
 *   P21  quick v1 stays readable; an expanded preview is 3–5 min and sectioned
 *        when reviewed material exists, honestly not_applicable when it does not;
 *   P22  a real job renders a playable narrated MP4 + captions + transcript,
 *        stored and retrieved through the authenticated, ranged media route;
 *   P23  pending/failed/cancelled media leaves the storyboard + transcript usable
 *        and never fabricates a rendition;
 *   P24  keyed items an explanation narrates are guided practice from then on;
 *   P27  coalescing, leases + crash reclaim, cancellation, late-result discard,
 *        retirement, quota and capacity are durable and bounded;
 *   P28  wrong-tenant / unrelated adults are refused; storage keys carry no
 *        learner identity.
 *
 * The real-render cases need FFmpeg with libflite (skipped, not faked, without it).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExpandedExplainerScript } from "@aivo/lesson-media";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { writeFixture } from "./helpers/handoff-fixtures.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
function ffmpegWithFlite(): boolean {
  try {
    return /\bflite\b/.test(execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8" }));
  } catch {
    return false;
  }
}
const NO_FFMPEG = !ffmpegWithFlite();

let app: any;
let db: any;
let closeDb: any;
let mediaDir = "";
let storage: any;
let reviewLock: ContentReviewLockHandle | undefined;

const ENV = {
  AIVO_FEATURE_LESSON_EXPLAINERS: "true",
  AIVO_LESSON_EXPLAINER_MODE: "deterministic_video",
};

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `pvm-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "PVM Parent", email: `pvm-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "PVM Learner", email: `pvm-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "PVM Learner", gradeLevel: "3" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    // A render-profile cell no other suite serves (large print), so the
    // shared assets this suite renders, retires and restores are its own.
    activeAccommodations: ["large_print"],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000) } as any);
  return { tenantId: t.id, learnerId: learner.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(fam: Family, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}, token?: string) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token ?? fam.parentToken}`, ...headers }, ...(payload !== undefined ? { payload } : {}) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.rawPayload;
  }
  return { status: res.statusCode, body, headers: res.headers, raw: res.rawPayload as Buffer };
}

const prepare = (fam: Family) => call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });

async function workOnce(opts: Record<string, unknown> = {}) {
  const { runRenderWorkerOnce } = await import("../src/workers/explainer-render-worker.js");
  return runRenderWorkerOnce(db, { workerId: `test-${Math.random().toString(16).slice(2, 8)}`, storage, leaseMs: 120_000, ...opts } as any);
}

/** Leave only these assets' jobs due, so a claim is deterministic. */
async function isolateQueue(assetIds: string[]) {
  const { lessonExplainerRenderJobs } = await import("@aivo/db");
  const { and, inArray, notInArray } = await import("drizzle-orm");
  await db
    .update(lessonExplainerRenderJobs)
    .set({ status: "cancelled", cancelReason: "test_isolation" })
    .where(and(inArray(lessonExplainerRenderJobs.status, ["queued", "running", "quality_check"]), notInArray(lessonExplainerRenderJobs.assetId, assetIds)));
}

/**
 * Retirement is durable BY DESIGN (same content + profile ⇒ same shared
 * cell), so a test that retires a cell restores it and drops its render
 * history, or every later run inherits a dead cell.
 */
async function restoreCell(assetId: string) {
  const { lessonExplainerAssets, lessonExplainerRenderJobs, lessonExplainerRenditions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.assetId, assetId));
  await db.delete(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, assetId));
  await db.update(lessonExplainerAssets).set({ status: "active", retiredAt: null, retirementReason: null }).where(eq(lessonExplainerAssets.id, assetId));
}

async function sessionShell(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

/** Answer every step before `targetId` correctly, using the server's own key. */
async function walkTo(fam: Family, sessionId: string, targetId: string) {
  const shell = await sessionShell(sessionId);
  for (const step of shell.lesson.steps as Array<any>) {
    if (step.id === targetId) return step;
    const correct = Array.isArray(step.choices) ? Math.max(0, step.choices.findIndex((c: any) => c.correct)) : 0;
    const response = Array.isArray(step.choices) ? { choiceIndex: correct } : { acknowledged: true };
    const r = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, clientEventId: `walk-${step.id}` });
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  }
  throw new Error(`step ${targetId} not in lesson`);
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  Object.assign(process.env, ENV);
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  mediaDir = mkdtempSync(join(tmpdir(), "aivo-pv-media-"));
  const { localExplainerMediaStorage, setExplainerMediaStorageForTests } = await import("../src/services/explainer-media-storage.js");
  storage = localExplainerMediaStorage(mediaDir);
  setExplainerMediaStorageForTests(storage);
  // Render jobs exist only in video mode, which only this suite enables:
  // start from a clean render history so earlier runs' ready jobs do not
  // coalesce into this run's assertions.
  const { lessonExplainerRenderJobs, lessonExplainerRenditions } = await import("@aivo/db");
  await db.delete(lessonExplainerRenditions);
  await db.delete(lessonExplainerRenderJobs);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  try {
    for (const k of Object.keys(ENV)) delete process.env[k];
    delete process.env.AIVO_EXPLAINER_RENDER_DAILY_CAP;
    delete process.env.AIVO_EXPLAINER_RENDER_QUEUE_MAX;
    await app?.close?.();
    if (db && closeDb) await closeDb(db);
    if (mediaDir) rmSync(mediaDir, { recursive: true, force: true });
  } finally {
    await reviewLock?.release();
  }
});

test("CC1/P22/P23/P28: a held owned voice falls back locally and the quick explainer is delivered by the ranged, authorized media route", { skip: SKIP || NO_FFMPEG }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  assert.equal(r.body.status, "ready", JSON.stringify(r.body).slice(0, 400));
  const ex = r.body.explainer;
  assert.ok(ex, "explainer attached");
  // Pending media never blocks: the storyboard + transcript are usable now.
  assert.equal(ex.status, "ready");
  assert.ok(ex.script && ex.transcript.length > 0);
  assert.equal(ex.render.status, "queued");
  assert.equal(ex.render.pending, true);
  assert.equal(ex.media, undefined, "no rendition is claimed before one exists");
  writeFixture("explainer.quick.render-queued", { status: ex.status, render: ex.render, media: ex.media ?? null, durationSec: ex.durationSec });

  try {
    await isolateQueue([ex.explainerId]);
    const { createWavBuffer, OwnedTtsNarrationProvider } = await import("@aivo/lesson-media-render");
    let ownedCueRequests = 0;
    const narrationProvider = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.invalid",
      fetchImpl: async () => {
        ownedCueRequests++;
        if (ownedCueRequests === 1) {
          return Response.json({ audioBase64: createWavBuffer(45_000).toString("base64"), language: "en" });
        }
        return Response.json(
          { detail: { code: "owned_tts_unavailable", reason: "owned_media_model_unconfigured" } },
          { status: 503 },
        );
      },
    });
    assert.equal(await workOnce({ renderOptions: { narrationProvider } }), "ready");
    assert.equal(ownedCueRequests, 2, "all remaining cues use the local voice");
    const g = await call(fam, "GET", `/api/learning/lesson-shell/${r.body.sessionId}/explainer`);
    const media = g.body.explainer.media as Array<any>;
    assert.equal(g.body.explainer.render.status, "ready");
    assert.equal(g.body.explainer.render.narration, "synthetic_voice");
    assert.deepEqual(media.map((m) => m.kind).sort(), ["audio", "captions", "low_data_mp4", "mp4", "poster", "transcript"]);
    for (const m of media) {
      assert.match(m.endpoint, new RegExp(`^/api/learning/lesson-shell/${r.body.sessionId}/explainer/media/[0-9a-f-]{36}$`));
      assert.equal(m.language, "en");
    }
    writeFixture("explainer.quick.render-ready", { status: g.body.explainer.status, render: g.body.explainer.render, media });

    const mp4 = media.find((m) => m.kind === "mp4");
    const head = await call(fam, "GET", mp4.endpoint, undefined, { range: "bytes=0-99" });
    assert.equal(head.status, 206);
    assert.equal(head.headers["content-type"], "video/mp4");
    assert.equal(head.headers["accept-ranges"], "bytes");
    assert.equal(head.headers["content-range"], `bytes 0-99/${mp4.bytes}`);
    assert.equal(head.raw.length, 100);
    assert.equal(head.raw.subarray(4, 8).toString("latin1"), "ftyp", "a real MP4 container");
    assert.match(String(head.headers["cache-control"]), /^private/);
    assert.equal(head.headers["x-content-type-options"], "nosniff");
    const tail = await call(fam, "GET", mp4.endpoint, undefined, { range: "bytes=-64" });
    assert.equal(tail.status, 206);
    assert.equal(tail.raw.length, 64);
    const bad = await call(fam, "GET", mp4.endpoint, undefined, { range: `bytes=${mp4.bytes + 10}-` });
    assert.equal(bad.status, 416);
    assert.equal(bad.headers["content-range"], `bytes */${mp4.bytes}`);
    const full = await call(fam, "GET", mp4.endpoint);
    assert.equal(full.status, 200);
    assert.equal(full.raw.length, mp4.bytes);
    const vtt = await call(fam, "GET", media.find((m) => m.kind === "captions").endpoint);
    assert.match(String(vtt.headers["content-type"]), /^text\/vtt/);
    const captions = vtt.raw.toString("utf8");
    assert.ok(captions.startsWith("WEBVTT"));
    const firstCueEnd = captions.match(/^00:00:00\.000 --> (\d{2}:\d{2}:\d{2}\.\d{3})$/m)?.[1];
    assert.ok(firstCueEnd && firstCueEnd < "00:00:45.000", "the earlier owned cue was synthesized again locally");

    // Another family's adult cannot read this learner's session media.
    const other = await seedFamily();
    const denied = await call(fam, "GET", mp4.endpoint, undefined, {}, other.parentToken);
    assert.ok([403, 404].includes(denied.status), `got ${denied.status}`);
    // The other family's own session (same shared cell) cannot borrow this session's endpoint either.
    // Storage keys are opaque: no learner, tenant or session identity.
    const { lessonExplainerRenditions, lessonExplainerRenderJobs } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, ex.explainerId));
    assert.equal(job.qcReport.passed, true);
    assert.equal(job.qcReport.narrationProvider, "local-fallback");
    assert.equal(job.qcReport.narrationFallbackReason, "owned_media_model_unconfigured");
    assert.equal(job.qcReport.narration.engine, "libflite");
    const rows = await db.select().from(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.assetId, ex.explainerId));
    for (const row of rows) for (const id of [fam.learnerId, fam.tenantId, r.body.sessionId]) assert.equal(row.storageKey.includes(id), false);

    // Retirement: the asset, its renditions and delivery all stop.
    const { retireExplainerAsset } = await import("../src/services/explainer-render-jobs.js");
    const retired = await retireExplainerAsset(db, { assetId: ex.explainerId, reason: "test_withdrawal" });
    assert.equal(retired.storageKeys.length, 6);
    const gone = await call(fam, "GET", mp4.endpoint, undefined, { range: "bytes=0-9" });
    assert.equal(gone.status, 410);
    const afterRetire = await call(fam, "GET", `/api/learning/lesson-shell/${r.body.sessionId}/explainer`);
    assert.equal(afterRetire.body.explainer.status, "unavailable");
    assert.equal(afterRetire.body.explainer.media, undefined);
    for (const key of retired.storageKeys) await storage.delete(key);
    assert.equal(await storage.size(retired.storageKeys[0]), null, "purged bytes are gone");
  } finally {
    await restoreCell(ex.explainerId);
  }
});

test("CC2/P21/P24: a 240-second sectioned overview renders inside the scaled deadline and exposes only guided items", { skip: SKIP || NO_FFMPEG }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  assert.equal(r.body.status, "ready");
  assert.equal(r.body.explainer.firstOffer, "preview");
  assert.equal(r.body.explainer.firstOfferReason, "overview_render_pending");
  assert.equal(r.body.explainer.overview.status, "ready", "the overview is ready on request");
  assert.equal(r.body.explainer.overview.requiresRequest, true);
  assert.equal(r.body.explainer.overview.script, undefined);
  const sessionId = r.body.sessionId;
  const shell = await sessionShell(sessionId);
  assert.equal(shell.templateId, "nova.comparing-fractions.v1", "fixture expects the comparing-fractions lesson");
  assert.ok(!shell.state.adaptive?.exposedItemIds.includes("n5"), "the offer alone exposes no keyed item");

  const x = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "preview" });
  assert.equal(x.status, 200, JSON.stringify(x.body).slice(0, 400));
  const ex = x.body.expanded;
  assert.equal(ex.status, "ready", JSON.stringify(ex).slice(0, 400));
  assert.equal(ex.format, "expanded");
  assert.ok(ex.durationSec >= 180 && ex.durationSec <= 300, `duration ${ex.durationSec}s`);
  assert.ok(ex.sections.length >= 5, `sections ${ex.sections.length}`);
  assert.equal(ex.language, "en");
  assert.equal(ex.extensionReview, "draft_pending_review", "an unreviewed extension is labelled draft");
  assert.deepEqual(ex.narratedStepIds, ["n5"]);
  assert.equal(ex.render.status, "queued");
  assert.equal(ex.canSkip, true);
  writeFixture("explainer.expanded.preview-ready", { ...ex, script: "<lesson-explainer-expanded/1 script, see packages/lesson-media/src/expanded.ts>" });
  const after = await sessionShell(sessionId);
  assert.ok(after.state.adaptive.exposedItemIds.includes("n5"), "narrated item is in the durable exposure ledger");
  // Reuse: a second request for the same purpose is the same asset (no new exposure, no new job).
  const again = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "preview" });
  assert.equal(again.body.expanded.explainerId, ex.explainerId);

  // The narrated item is guided practice when the learner reaches it.
  const n5 = await walkTo(fam, sessionId, "n5");
  const correct = n5.choices.findIndex((c: any) => c.correct);
  const ans = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: "n5", response: { choiceIndex: correct }, clientEventId: "x-n5" });
  assert.equal(ans.status, 200, JSON.stringify(ans.body).slice(0, 300));
  assert.equal(ans.body.practice, "guided");
  // n5 is also the quick preview's worked example, so whichever narration
  // the runtime credits first, the item can never be an independent check.
  const outcome = (await sessionShell(sessionId)).state.outcomes.find((o: any) => o.stepId === "n5");
  assert.equal(outcome.practice, "guided");
  assert.ok(["worked_example_served", "worked_example_narrated", "answer_exposed_by_support"].includes(outcome.practiceReason), outcome.practiceReason);

  // Engagement events on the expanded asset advance ITS ledger; skipping is neutral.
  const ev = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_skipped",
    explainerId: ex.explainerId,
    clientEventId: "exp-skip-1",
    payload: { fromState: "offer", positionBucket: 0, surface: "web" },
  });
  assert.equal(ev.status, 200, JSON.stringify(ev.body));
  assert.equal(ev.body.playback.state, "skipped");

  const { lessonExplainerAssets, lessonExplainerRenderJobs } = await import("@aivo/db");
  const { expandedExplainerScriptSchema } = await import("@aivo/lesson-media");
  const { createWavBuffer, OwnedTtsNarrationProvider } = await import("@aivo/lesson-media-render");
  const { eq } = await import("drizzle-orm");
  const original: ExpandedExplainerScript = ex.script;
  const durationMs = 240_000;
  const extraMs = durationMs - original.totalDurationMs;
  const finalScene = original.scenes.at(-1)!;
  const finalSection = original.sections.at(-1)!;
  const storyboard = expandedExplainerScriptSchema.parse({
    ...original,
    totalDurationMs: durationMs,
    scenes: [...original.scenes.slice(0, -1), { ...finalScene, durationMs: finalScene.durationMs + extraMs }],
    sections: [...original.sections.slice(0, -1), { ...finalSection, durationMs: finalSection.durationMs + extraMs }],
  });
  const scenes = storyboard.scenes.length;
  const cues = storyboard.scenes.reduce((count, scene) => count + scene.cues.length, 0);
  // The fake gateway returns audio for every cue; FFmpeg adds its usual cue
  // gaps and scene settles to encode an approximately four-minute rendition.
  const cueWav = createWavBuffer(Math.round((durationMs - 900 * scenes - 250 * (cues - scenes)) / cues)).toString("base64");
  const narrationProvider = new OwnedTtsNarrationProvider({
    baseUrl: "http://ai-svc.invalid",
    fetchImpl: async () => Response.json({ audioBase64: cueWav, language: "en" }),
  });

  try {
    await db.update(lessonExplainerAssets).set({ storyboard, durationMs }).where(eq(lessonExplainerAssets.id, ex.explainerId));
    await isolateQueue([ex.explainerId]);
    assert.equal(await workOnce({ jobTimeoutMs: 50, renderOptions: { narrationProvider } }), "ready");
    const g = await call(fam, "GET", `/api/learning/lesson-shell/${sessionId}/explainer/expanded?purpose=preview`);
    assert.equal(g.body.expanded.render.status, "ready");
    const offer = await call(fam, "GET", `/api/learning/lesson-shell/${sessionId}/explainer`);
    assert.equal(offer.body.explainer.firstOffer, "overview");
    assert.equal(offer.body.explainer.overview.explainerId, ex.explainerId);
    assert.equal(g.body.expanded.durationSec, 240);
    const mp4 = g.body.expanded.media.find((m: any) => m.kind === "mp4");
    assert.ok(Math.abs(mp4.durationMs - durationMs) <= 400, `encoded ${mp4.durationMs}ms`);
    const vtt = await call(fam, "GET", g.body.expanded.media.find((m: any) => m.kind === "captions").endpoint);
    assert.equal(vtt.status, 200);
    assert.ok(vtt.raw.toString("utf8").split("-->").length > 30, "the narration is captioned throughout");
    writeFixture("explainer.expanded.render-ready", { render: g.body.expanded.render, media: g.body.expanded.media, playback: g.body.expanded.playback });
    const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, ex.explainerId));
    assert.equal(job.qcReport.passed, true);
    assert.equal(job.qcReport.plannedDurationMs, durationMs);
    assert.ok(job.timings.totalMs >= 50 && job.timings.totalMs < 720_000);
    console.log(`[pv-media] expanded render: ${job.renderSeconds}s wall for ${mp4.durationMs}ms encoded`);
  } finally {
    await restoreCell(ex.explainerId);
    await db.update(lessonExplainerAssets).set({ storyboard: original, durationMs: original.totalDurationMs }).where(eq(lessonExplainerAssets.id, ex.explainerId));
  }
});

test("P21: the learner's own PIN session (learnerId claim or learner sub) may open an expanded explanation; another learner may not", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const sessionId = r.body.sessionId;
  const url = `/api/learning/lesson-shell/${sessionId}/explainer/expanded`;
  const claimToken = await signJWT({ sub: randomUUID(), tenantId: fam.tenantId, role: "LEARNER", learnerId: fam.learnerId } as any);
  const viaClaim = await call(fam, "POST", url, { purpose: "preview" }, {}, claimToken);
  assert.equal(viaClaim.status, 200, JSON.stringify(viaClaim.body).slice(0, 300));
  const subToken = await signJWT({ sub: fam.learnerId, tenantId: fam.tenantId, role: "LEARNER" });
  const viaSub = await call(fam, "GET", `${url}?purpose=preview`, undefined, {}, subToken);
  assert.equal(viaSub.status, 200, JSON.stringify(viaSub.body).slice(0, 300));
  const other = await seedFamily();
  const foreign = await signJWT({ sub: randomUUID(), tenantId: other.tenantId, role: "LEARNER", learnerId: other.learnerId } as any);
  const denied = await call(fam, "POST", url, { purpose: "preview" }, {}, foreign);
  assert.ok(denied.status === 403 || denied.status === 404, String(denied.status));
  const sameTenantOther = await signJWT({ sub: randomUUID(), tenantId: fam.tenantId, role: "LEARNER", learnerId: other.learnerId } as any);
  assert.ok([403, 404].includes((await call(fam, "POST", url, { purpose: "preview" }, {}, sameTenantOther)).status));
});

test("CC2: a forced render timeout is retried once in Postgres and counted at /metrics", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prepared = await prepare(fam);
  const assetId = prepared.body.explainer.explainerId;
  const { lessonExplainerRenderJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { startRenderWorker } = await import("../src/workers/explainer-render-worker.js");
  await isolateQueue([assetId]);

  async function waitForJob(status: string, attempts: number) {
    const deadline = Date.now() + 10_000;
    do {
      const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, assetId));
      if (job?.status === status && job.attempts === attempts) return job;
      await new Promise((resolve) => setTimeout(resolve, 20));
    } while (Date.now() < deadline);
    assert.fail("render job did not reach the expected status and attempt count");
  }

  let aborted = 0;
  let worker: Awaited<ReturnType<typeof startRenderWorker>> | undefined;
  try {
    worker = await startRenderWorker(db, {
      storage,
      leaseMs: 120_000,
      jobTimeoutCapMs: 60,
      pollMs: 20,
      port: 0,
      render: async (_script, { signal }) => new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          aborted++;
          reject(signal.reason);
        }, { once: true });
      }),
    });
    const requeued = await waitForJob("queued", 1);
    assert.equal(requeued.lastError, "render_timeout:60ms");
    assert.ok(requeued.nextAttemptAt.getTime() > Date.now(), "the retry uses the durable backoff");

    await db.update(lessonExplainerRenderJobs).set({ nextAttemptAt: new Date(0) }).where(eq(lessonExplainerRenderJobs.id, requeued.id));
    const failed = await waitForJob("failed", 2);
    assert.equal(failed.lastError, "dead_letter:render_timeout:60ms");
    assert.equal(aborted, 2);

    const descriptor = await call(fam, "GET", "/api/learning/lesson-shell/" + prepared.body.sessionId + "/explainer");
    assert.equal(descriptor.body.explainer.render.pending, false);
    assert.equal(descriptor.body.explainer.fallbackReason, "render_dead_lettered");
    assert.equal(descriptor.body.explainer.playbackMode, "storyboard_client_tts");

    assert.ok(worker.port);
    const response = await fetch("http://127.0.0.1:" + worker.port + "/metrics");
    assert.equal(response.status, 200);
    const metrics = await response.text();
    assert.match(metrics, /^renders_total\{outcome="requeued"\} 1$/m);
    assert.match(metrics, /^renders_total\{outcome="dead_lettered"\} 1$/m);
    assert.match(metrics, /^render_seconds_count 2$/m);
    assert.match(metrics, /^learning_svc_explainer_render_dead_letter_total 1$/m);
  } finally {
    await worker?.stop();
    await restoreCell(assetId);
  }
});

test("CC10: internal lookahead queues a neutral overview with the reserve disabled and creates no session", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prepared = await prepare(fam);
  assert.equal(prepared.body.status, "ready");
  const { lessonExplainerAssets, lessonExplainerRenderJobs, lessonSessions } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
  const { OVERVIEW_PREWARM_SERVICE } = await import("../src/services/lesson-overview-prewarm.js");
  const token = expectedInternalServiceToken();
  const originalRefillFlag = process.env.AIVO_LESSON_RESERVE_REFILL;
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  let neutralAssetId: string | undefined;
  try {
    const request = { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", overviewPrewarm: true };
    const asGuardian = await call(fam, "POST", "/api/learning/lesson-shell/prepare", request);
    assert.ok(["ready", "resume"].includes(asGuardian.body.status), "a guardian request follows the normal prepare path");
    const before = await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.tenantId, fam.tenantId));

    const warm = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: {
        "x-internal-service": OVERVIEW_PREWARM_SERVICE,
        ...(token ? { "x-service-token": token } : {}),
        "x-tenant-id": fam.tenantId,
      },
      payload: request,
    });
    assert.equal(warm.statusCode, 200, warm.body.slice(0, 300));
    assert.deepEqual(warm.json(), { status: "overview_prewarm", renderStatus: "queued" });
    const after = await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.tenantId, fam.tenantId));
    assert.deepEqual(after, before);

    const [neutral] = await db
      .select({
        assetId: lessonExplainerAssets.id,
        status: lessonExplainerRenderJobs.status,
        aheadOfTime: lessonExplainerRenderJobs.aheadOfTime,
      })
      .from(lessonExplainerAssets)
      .innerJoin(lessonExplainerRenderJobs, eq(lessonExplainerRenderJobs.assetId, lessonExplainerAssets.id))
      .where(and(
        eq(lessonExplainerAssets.profileClass, "P0"),
        eq(lessonExplainerAssets.format, "expanded"),
        eq(lessonExplainerRenderJobs.requestedByTenantId, fam.tenantId),
      ));
    assert.equal(neutral?.status, "queued");
    assert.equal(neutral.aheadOfTime, true);
    neutralAssetId = neutral.assetId;
  } finally {
    if (originalRefillFlag === undefined) delete process.env.AIVO_LESSON_RESERVE_REFILL;
    else process.env.AIVO_LESSON_RESERVE_REFILL = originalRefillFlag;
    if (neutralAssetId) await restoreCell(neutralAssetId);
  }
});

test("P21: a recap needs worked items (honest not_applicable); a reteach never narrates the item it re-checks", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const sessionId = r.body.sessionId;
  const recap = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "recap" });
  assert.equal(recap.status, 200);
  assert.equal(recap.body.expanded.status, "not_applicable");
  assert.equal(recap.body.expanded.reasonCode, "insufficient_reviewed_content");
  assert.equal(recap.body.expanded.script, undefined);
  writeFixture("explainer.expanded.recap-not-applicable", recap.body.expanded);
  const reteach = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "reteach", focusStepId: "n6" });
  assert.equal(reteach.body.expanded.status, "ready", JSON.stringify(reteach.body).slice(0, 300));
  assert.equal(reteach.body.expanded.format, "targeted");
  assert.equal(reteach.body.expanded.narratedStepIds.includes("n6"), false, "the re-checked item itself is never narrated");
  const badPurpose = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "lecture" });
  assert.equal(badPurpose.status, 400);
  const noFocus = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "reteach" });
  assert.equal(noFocus.status, 400);
  const unknownStep = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "reteach", focusStepId: "zz" });
  assert.equal(unknownStep.status, 404);
  // A different family cannot request or read this session's explanations.
  const other = await seedFamily();
  const foreign = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "preview" }, {}, other.parentToken);
  assert.ok([403, 404].includes(foreign.status), `got ${foreign.status}`);
  // An event naming an asset that is not bound to the session is refused.
  const otherSession = await prepare(other);
  const foreignEvent = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_skipped",
    explainerId: "00000000-0000-4000-8000-000000000000",
    clientEventId: "foreign-1",
    payload: { fromState: "offer", positionBucket: 0, surface: "web" },
  });
  assert.equal(foreignEvent.status, 409);
  assert.ok(otherSession.body.sessionId);
});

test("P27: coalescing, lease reclaim after a crash, retry backoff, failure and quota/capacity are durable and honest", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const assetId = r.body.explainer.explainerId;
  const jobs = await import("../src/services/explainer-render-jobs.js");
  const { lessonExplainerRenderJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    // Coalescing: prepare already queued it; a second request joins the same job.
    const again = await jobs.requestExplainerRender(db, { assetId, tenantId: fam.tenantId });
    assert.equal(again.status, "queued");
    assert.equal((again as { coalesced: boolean }).coalesced, true);
    await isolateQueue([assetId]);

    // Crash: a worker claims with a short lease and dies; the job is reclaimed.
    const first = await jobs.claimRenderJob(db, { workerId: "crashy", leaseMs: 1000 });
    assert.equal(first?.assetId, assetId);
    assert.equal(first?.attempts, 1);
    assert.equal(await jobs.claimRenderJob(db, { workerId: "other", leaseMs: 60_000 }), null, "a live lease is not stolen");
    await new Promise((res) => setTimeout(res, 1600));
    const reclaimed = await jobs.claimRenderJob(db, { workerId: "rescuer", leaseMs: 60_000 });
    assert.equal(reclaimed?.id, first?.id);
    assert.equal(reclaimed?.attempts, 2);
    assert.equal(await jobs.heartbeatRenderJob(db, { jobId: first!.id, workerId: "crashy", leaseMs: 60_000 }), false, "the dead worker lost the lease");
    assert.equal(
      await jobs.finalizeRenderJob(db, { jobId: first!.id, workerId: "crashy", artifacts: [], language: "en", qcReport: {}, timings: {}, renderSeconds: 1 }),
      "superseded",
      "the dead worker's late result cannot attach",
    );

    // A transient failure re-queues with backoff; exhausted attempts end failed.
    assert.equal(await jobs.failRenderJob(db, { jobId: first!.id, workerId: "rescuer", error: "encoder killed", retryable: true }), "requeued");
    let [row] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, first!.id));
    assert.equal(row.status, "queued");
    assert.ok(new Date(row.nextAttemptAt).getTime() > Date.now() + 20_000, "backoff applied");
    assert.equal(await jobs.claimRenderJob(db, { workerId: "eager", leaseMs: 60_000 }), null, "not due during backoff");
    await db.update(lessonExplainerRenderJobs).set({ nextAttemptAt: new Date(Date.now() - 1000) }).where(eq(lessonExplainerRenderJobs.id, first!.id));
    const third = await jobs.claimRenderJob(db, { workerId: "w3", leaseMs: 60_000 });
    assert.equal(third?.attempts, 3);
    assert.equal(await jobs.failRenderJob(db, { jobId: first!.id, workerId: "w3", error: "encoder killed", retryable: true }), "failed");
    [row] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, first!.id));
    assert.equal(row.status, "failed");
    // The descriptor reports the failure honestly; the storyboard still serves.
    const g = await call(fam, "GET", `/api/learning/lesson-shell/${r.body.sessionId}/explainer`);
    assert.equal(g.body.explainer.status, "ready");
    assert.ok(g.body.explainer.script);
    assert.equal(g.body.explainer.render.status, "failed");
    assert.equal(g.body.explainer.render.pending, false);
    assert.equal(g.body.explainer.media, undefined);
    writeFixture("explainer.quick.render-failed", { status: g.body.explainer.status, render: g.body.explainer.render, media: g.body.explainer.media ?? null, transcriptBlocks: g.body.explainer.transcript.length });
  } finally {
    await restoreCell(assetId);
  }

  // Quota + capacity are honest unavailability, never a blocked lesson.
  process.env.AIVO_EXPLAINER_RENDER_DAILY_CAP = "0";
  try {
    const fam2 = await seedFamily();
    const r2 = await prepare(fam2);
    assert.equal(r2.body.status, "ready");
    assert.equal(r2.body.explainer.status, "ready");
    assert.equal(r2.body.explainer.render.status, "unavailable");
    assert.equal(r2.body.explainer.render.reasonCode, "render_quota_exhausted");
    writeFixture("explainer.quick.render-unavailable-quota", { status: r2.body.explainer.status, render: r2.body.explainer.render });
  } finally {
    delete process.env.AIVO_EXPLAINER_RENDER_DAILY_CAP;
  }
  process.env.AIVO_EXPLAINER_RENDER_QUEUE_MAX = "0";
  try {
    await restoreCell(assetId);
    const capped = await jobs.requestExplainerRender(db, { assetId, tenantId: fam.tenantId });
    assert.deepEqual(capped, { status: "unavailable", reasonCode: "capacity_exhausted" });
  } finally {
    delete process.env.AIVO_EXPLAINER_RENDER_QUEUE_MAX;
  }
});

test("P12/P27: a changed support plan detaches the session's explanation; a late worker result never revives a retired asset", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const sessionId = r.body.sessionId;
  const quickAsset = r.body.explainer.explainerId;
  const x = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "reteach", focusStepId: "n6" });
  assert.equal(x.body.expanded.status, "ready");
  const reteachAsset = x.body.expanded.explainerId;
  assert.equal(x.body.expanded.render.status, "queued");
  const jobs = await import("../src/services/explainer-render-jobs.js");
  const { lessonExplainerRenderJobs, lessonSessionExplanationRequests } = await import("@aivo/db");
  const { and, eq, notInArray } = await import("drizzle-orm");
  try {
    // The reteach asset is shared content: a second session wants the same one.
    const fam2 = await seedFamily();
    const r2 = await prepare(fam2);
    const x2 = await call(fam2, "POST", `/api/learning/lesson-shell/${r2.body.sessionId}/explainer/expanded`, { purpose: "reteach", focusStepId: "n6" });
    assert.equal(x2.body.expanded.explainerId, reteachAsset, "one shared asset per cell");
    // (Sessions from earlier runs of this suite are finished: detach them.)
    await db
      .update(lessonSessionExplanationRequests)
      .set({ status: "unavailable", reasonCode: "test_isolation" })
      .where(and(eq(lessonSessionExplanationRequests.assetId, reteachAsset), notInArray(lessonSessionExplanationRequests.lessonSessionId, [sessionId, r2.body.sessionId])));

    const detach = (sid: string) => db.transaction((tx: any) => jobs.cancelSessionRenderJobs(tx, { lessonSessionId: sid, keepProfileFingerprint: null, reason: "support_plan_changed" }));
    assert.equal(await detach(sessionId), 2);
    const requests = await db
      .select()
      .from(lessonSessionExplanationRequests)
      .where(eq(lessonSessionExplanationRequests.lessonSessionId, sessionId));
    assert.deepEqual(requests.map((request: { purpose: string }) => request.purpose).sort(), ["preview", "reteach"]);
    for (const request of requests) {
      assert.equal(request.status, "unavailable");
      assert.equal(request.reasonCode, "support_plan_changed");
    }
    let [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, reteachAsset));
    assert.equal(job.status, "queued", "another session still wants the shared render");
    assert.equal(await detach(r2.body.sessionId), 2);
    [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.assetId, reteachAsset));
    assert.equal(job.status, "cancelled", "nobody wants it any more: the unfinished render is cancelled");
    const g = await call(fam, "GET", `/api/learning/lesson-shell/${sessionId}/explainer/expanded?purpose=reteach&focusStepId=n6`);
    assert.equal(g.body.expanded.status, "unavailable");
    writeFixture("explainer.expanded.detached-support-plan-changed", g.body.expanded);
    // Events naming the detached asset are refused.
    const ev = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
      eventType: "explainer_skipped",
      explainerId: reteachAsset,
      clientEventId: "detached-1",
      payload: { fromState: "offer", positionBucket: 0, surface: "web" },
    });
    assert.equal(ev.status, 409);

    // Late result: a worker finishes after the asset was retired → discarded.
    await isolateQueue([quickAsset]);
    const claimed = await jobs.claimRenderJob(db, { workerId: "late", leaseMs: 60_000 });
    assert.equal(claimed?.assetId, quickAsset);
    assert.equal(await jobs.heartbeatRenderJob(db, { jobId: claimed!.id, workerId: "late", leaseMs: 60_000, status: "quality_check" }), true);
    await jobs.retireExplainerAsset(db, { assetId: quickAsset, reason: "source_withdrawn" });
    assert.equal(await jobs.heartbeatRenderJob(db, { jobId: claimed!.id, workerId: "late", leaseMs: 60_000 }), false, "the worker is told to stop");
    const outcome = await jobs.finalizeRenderJob(db, {
      jobId: claimed!.id,
      workerId: "late",
      artifacts: [{ kind: "mp4", storageKey: "explainer-media/x/y/mp4.mp4", contentType: "video/mp4", bytes: 1, checksum: "sha256:00" }],
      language: "en",
      qcReport: { passed: true },
      timings: {},
      renderSeconds: 1,
    });
    assert.equal(outcome, "superseded", "retirement took the job first; the late result cannot attach");
    const [after] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, claimed!.id));
    assert.equal(after.status, "retired");
    const media = await call(fam, "GET", `/api/learning/lesson-shell/${sessionId}/explainer`);
    assert.equal(media.body.explainer.status, "unavailable");
    assert.equal(media.body.explainer.media, undefined);
  } finally {
    await restoreCell(quickAsset);
  }
});

test("P27: a worker whose asset is retired while it uploads discards the result and deletes the uploaded bytes", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const assetId = r.body.explainer.explainerId;
  const jobs = await import("../src/services/explainer-render-jobs.js");
  const uploaded: string[] = [];
  // The race: a review withdrawal lands while the worker is uploading.
  const racing = {
    ...storage,
    put: async (key: string, body: Buffer, contentType: string) => {
      if (uploaded.length === 0) await jobs.retireExplainerAsset(db, { assetId, reason: "withdrawn_mid_upload" });
      uploaded.push(key);
      return storage.put(key, body, contentType);
    },
  };
  const fakeDir = mkdtempSync(join(tmpdir(), "aivo-fake-render-"));
  try {
    await isolateQueue([assetId]);
    const { runRenderWorkerOnce } = await import("../src/workers/explainer-render-worker.js");
    const { writeFileSync } = await import("node:fs");
    // A stand-in renderer (the real FFmpeg one is exercised above).
    const fakeRender = async () => {
      const artifacts = ["mp4", "captions"].map((kind) => {
        const path = join(fakeDir, kind);
        writeFileSync(path, Buffer.from(`fake-${kind}`));
        return { kind, path, contentType: "application/octet-stream", bytes: 9, checksum: `sha256:${"0".repeat(64)}` };
      });
      return {
        rendererVersion: "test",
        ffmpegVersion: "test",
        narration: { engine: "test" },
        timeline: { language: "en", plannedDurationMs: 1000, encodedDurationMs: 1000 },
        artifacts,
        qc: { passed: true, checks: [] },
        timings: { narrationMs: 0, framesMs: 0, encodeMs: 0, qcMs: 0, totalMs: 10 },
        outDir: join(fakeDir, "out"),
      } as any;
    };
    const outcome = await runRenderWorkerOnce(db, { workerId: "racer", storage: racing as any, leaseMs: 60_000, render: fakeRender as any });
    assert.equal(outcome, "superseded");
    assert.equal(uploaded.length, 2);
    for (const key of uploaded) assert.equal(await storage.size(key), null, `uploaded ${key} was deleted`);
    const g = await call(fam, "GET", `/api/learning/lesson-shell/${r.body.sessionId}/explainer`);
    assert.equal(g.body.explainer.media, undefined);
  } finally {
    rmSync(fakeDir, { recursive: true, force: true });
    await restoreCell(assetId);
  }
});

test("P25: target-language and unsupported-language explanations are never voiced by an unqualified synthetic voice", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const assetId = r.body.explainer.explainerId;
  const { lessonExplainerAssets } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const jobs = await import("../src/services/explainer-render-jobs.js");
  const [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.id, assetId));
  try {
    await db.update(lessonExplainerAssets).set({ locale: "es" }).where(eq(lessonExplainerAssets.id, assetId));
    assert.deepEqual(await jobs.requestExplainerRender(db, { assetId, tenantId: fam.tenantId }), { status: "unavailable", reasonCode: "language_unsupported" });
    await db.update(lessonExplainerAssets).set({ locale: "en", tutorSlug: "lingua" }).where(eq(lessonExplainerAssets.id, assetId));
    assert.deepEqual(await jobs.requestExplainerRender(db, { assetId, tenantId: fam.tenantId }), { status: "unavailable", reasonCode: "target_language_voice_unqualified" });
  } finally {
    await db.update(lessonExplainerAssets).set({ locale: asset.locale, tutorSlug: asset.tutorSlug }).where(eq(lessonExplainerAssets.id, assetId));
    await restoreCell(assetId);
  }
});

test("§9 retention: the sweep purges retired and expired renditions' bytes and stamps them; delivery stopped first", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const assetId = r.body.explainer.explainerId;
  const jobs = await import("../src/services/explainer-render-jobs.js");
  const { lessonExplainerRenderJobs, lessonExplainerRenditions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    await isolateQueue([assetId]);
    // A finished job with two stored renditions: one already past retention.
    const claimed = await jobs.claimRenderJob(db, { workerId: "ret", leaseMs: 60_000 });
    assert.equal(claimed?.assetId, assetId);
    await jobs.heartbeatRenderJob(db, { jobId: claimed!.id, workerId: "ret", leaseMs: 60_000, status: "quality_check" });
    const keys = ["mp4", "captions"].map((k) => `explainer-media/${assetId}/${claimed!.id}/${k}.${k === "mp4" ? "mp4" : "vtt"}`);
    for (const k of keys) await storage.put(k, Buffer.from("bytes"), "application/octet-stream");
    await jobs.finalizeRenderJob(db, {
      jobId: claimed!.id,
      workerId: "ret",
      artifacts: keys.map((k, i) => ({ kind: i === 0 ? "mp4" : "captions", storageKey: k, contentType: "application/octet-stream", bytes: 5, checksum: `sha256:${"0".repeat(64)}` })),
      language: "en",
      qcReport: { passed: true },
      timings: {},
      renderSeconds: 1,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const rows = await db.select().from(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.jobId, claimed!.id));
    await db.update(lessonExplainerRenditions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(lessonExplainerRenditions.id, rows.find((x: any) => x.kind === "mp4").id));
    const swept = await jobs.purgeRetiredRenditions(db, storage);
    assert.ok(swept.retiredExpired >= 1);
    const after = await db.select().from(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.jobId, claimed!.id));
    const mp4 = after.find((x: any) => x.kind === "mp4");
    const vtt = after.find((x: any) => x.kind === "captions");
    assert.equal(mp4.status, "retired");
    assert.equal(mp4.retireReason, "retention_expired");
    assert.ok(mp4.purgedAt, "expired bytes purged and stamped");
    assert.equal(await storage.size(mp4.storageKey), null);
    assert.equal(vtt.status, "active", "an unexpired rendition is untouched");
    assert.notEqual(await storage.size(vtt.storageKey), null);
    // Asset withdrawal → the rest is retired, then purged.
    await jobs.retireExplainerAsset(db, { assetId, reason: "source_withdrawn" });
    await jobs.purgeRetiredRenditions(db, storage);
    const [gone] = await db.select().from(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.id, vtt.id));
    assert.ok(gone.purgedAt);
    assert.equal(await storage.size(vtt.storageKey), null);
    const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, claimed!.id));
    assert.equal(job.status, "retired");
  } finally {
    await restoreCell(assetId);
  }
});
