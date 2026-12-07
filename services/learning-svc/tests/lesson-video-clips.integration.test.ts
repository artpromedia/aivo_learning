import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import {
  closeDb, createDb, generatedClipAssets, lessonExplainerAssets, lessonExplainerRenderJobs,
  videoGenerationBudgetLedger,
} from "@aivo/db";
import {
  expandedExplainerScriptSchema, type ExpandedExplainerScript, type ExplainerScene,
} from "@aivo/lesson-media";
import {
  composeSlideshowWithApprovedClips, embeddedC2paManifestDigest, NARRATION_ENGINE,
  RENDERER_VERSION, runProcess, type C2paSigningOptions,
} from "@aivo/lesson-media-render";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { requestExplainerRender } from "../src/services/explainer-render-jobs.js";
import { localExplainerMediaStorage } from "../src/services/explainer-media-storage.js";
import { renderInfoFor } from "../src/services/lesson-explanations.js";
import {
  clipHash, clipObjectKey, clipObjectUri, type ClipObjects,
} from "../src/services/lesson-video-clip-assets.js";
import { prepareOverviewClips } from "../src/services/lesson-video-clips.js";
import { runRenderWorkerOnce } from "../src/workers/explainer-render-worker.js";

const SKIP = dbSuiteSkip();
const WEIGHTS = `sha256:${"a".repeat(64)}`;
const LORA = `sha256:${"b".repeat(64)}`;
const DETECTOR = `sha256:${"c".repeat(64)}`;
const BUCKET = "lesson-video-fixture";
const LEVEL = { deliveryLevel: "6", readingDemand: "5", source: "lesson_cell" } as const;
const ENV = {
  AIVO_LESSON_SCRIPT_MODE: "llm_required",
  AIVO_LESSON_EXPLAINER_MODE: "deterministic_plus_generated_clips",
  AIVO_VIDEO_CLIP_BUCKET: BUCKET,
  AIVO_VIDEO_ARTIFACT_DIGEST: WEIGHTS,
  AIVO_VIDEO_LORA_DIGEST: LORA,
  AIVO_VIDEO_DAILY_BUDGET_USD: "2",
  AIVO_VIDEO_ESTIMATED_SHOT_COST_USD: "0.10",
  AI_SVC_URL: "http://ai-svc.local",
  INTERNAL_AI_TOKEN: "test-fixture-only",
  NODE_ENV: "test",
};
let db: ReturnType<typeof createDb>;
let work: string;
let sample: Buffer;

before(async () => {
  if (SKIP) return;
  db = createDb(process.env.DATABASE_URL!);
  work = await mkdtemp(join(tmpdir(), "aivo-clip-fixture-"));
  const video = join(work, "source.mp4");
  await runProcess("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
    "color=c=steelblue:s=832x480:r=16", "-frames:v", "81", "-an",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", video,
  ], { timeoutMs: 30_000 });
  sample = await readFile(video);
});

after(async () => {
  if (SKIP) return;
  if (db) await closeDb(db);
  if (work) await rm(work, { recursive: true, force: true });
});

function script(): ExpandedExplainerScript {
  const descriptions = [
    ["objective", "See how motion follows a pattern."],
    ["concept", "The ball rolls down the ramp under gravity."],
    ["concept", "The moon orbits the earth."],
    ["recap", "We described two examples of motion."],
    ["recap", "The picture helps us describe a path."],
    ["lesson_transition", "Now try an example."],
  ] as const;
  const scenes = descriptions.map(([kind, text], index): ExplainerScene => ({
    id: `scene-${index}`, label: `Idea ${index + 1}`, kind,
    durationMs: 30_000, cues: [{ atMs: 0, durationMs: 5_000, text }],
    onScreenText: [], motionLevel: "gentle", lessonFactRefs: [`steps[${index}]`],
    accessibilityDescription: text,
  }));
  return expandedExplainerScriptSchema.parse({
    schemaVersion: "lesson-explainer-expanded/1", composerVersion: "test-v1",
    purpose: "preview", lessonTemplateId: "example-science", lessonVersion: 1,
    lessonContentHash: `sha256:${clipHash(randomUUID())}`, lessonTitle: "Motion", objective: "Describe motion.",
    skillCode: "science.motion", tutorSlug: "nova", tutorName: "Nova", tutorEmoji: "🔬",
    locale: "en", durationPolicy: { minMs: 180_000, maxMs: 300_000 }, totalDurationMs: 180_000,
    sections: [
      { id: "intro", kind: "goal", title: "Preview", startMs: 0, durationMs: 30_000, sceneIds: ["scene-0"] },
      { id: "idea", kind: "idea", title: "Ideas", startMs: 30_000, durationMs: 60_000, sceneIds: ["scene-1", "scene-2"] },
      { id: "recap", kind: "key_ideas", title: "Recap", startMs: 90_000, durationMs: 90_000, sceneIds: ["scene-3", "scene-4", "scene-5"] },
    ],
    scenes, keyIdeas: [], vocabulary: [],
    transcript: scenes.map((scene, index) => ({
      sceneId: scene.id, label: scene.label, startMs: index * 30_000,
      text: scene.cues[0]!.text, description: scene.accessibilityDescription,
    })),
    narratedStepIds: [], reservedCheckStepIds: [],
  });
}

function fakeAdapters() {
  const calls: string[] = [];
  const approved = new Map<string, Buffer>();
  const pngs = new Map<string, Buffer>();
  const objects: ClipObjects = {
    async putKeyframe(png, digest) {
      assert.equal(clipHash(png), digest);
      pngs.set(clipObjectUri(BUCKET, "keyframes", digest), png);
    },
    async readQuarantine(digest) {
      assert.equal(digest, clipHash(sample));
      return sample;
    },
    async putApproved(body, digest) {
      assert.equal(clipHash(body), digest);
      approved.set(clipObjectKey("approved", digest), body);
    },
    async readApproved(digest) {
      return approved.get(clipObjectKey("approved", digest))!;
    },
  };
  const transport = async (request: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const path = new URL(String(request)).pathname;
    const body = JSON.parse(String(init?.body));
    calls.push(path);
    assert.equal((init?.headers as Record<string, string>)["X-Internal-Auth"], "test-fixture-only");
    if (path === "/api/ai/lesson-video/shots/list") {
      assert.deepEqual(body.level, { delivery_level: "6", reading_demand: "5", source: "lesson_cell" });
      assert.equal(body.scenes.length, 2);
      assert.equal(JSON.stringify(body).includes("The ball"), false);
      return Response.json({ overview_id: body.overview_id, shots: body.scenes.map((scene: {
        scene_id: string; templates: string[]; motions: string[]; subjects: string[]; keyframe_ref: string;
      }) => ({
        shot_id: `shot-${scene.scene_id}`, scene_id: scene.scene_id, template: scene.templates[0],
        motion: scene.motions[0], subjects: scene.subjects, keyframe_ref: scene.keyframe_ref, duration_s: 5, seed: 42,
      })) });
    }
    if (path === "/api/ai/lesson-video/shots/review") {
      return Response.json({ verdict: { shot_id: body.shot.shot_id, approved: true, reasons: [] },
        prompt: "A clear educational illustration of the motion." });
    }
    if (path === "/api/ai/v1/video/clips") {
      assert.equal(body.shots.length, 1);
      assert.equal(clipHash(pngs.get(body.shots[0].keyframe.uri)!), body.shots[0].keyframe.sha256);
      const sha256 = clipHash(sample);
      return Response.json({ results: [{ index: 0, error: null, job: {
        job_id: "fixture", status: "succeeded", timings_ms: {},
        weights_digest: WEIGHTS, lora_digest: LORA, error: null,
        artifact: { uri: clipObjectUri(BUCKET, "quarantine", sha256), sha256, frames: 81, fps: 16 },
      } }] });
    }
    assert.ok(path.startsWith("/api/ai/lesson-video/gates/") || path === "/api/ai/redteam/vision-clip-review");
    assert.deepEqual(body.frames.map((frame: { frame_index: number }) => frame.frame_index), [0, 27, 54, 80]);
    for (const frame of body.frames) {
      assert.equal(frame.frame_digest, `sha256:${clipHash(Buffer.from(frame.image_base64, "base64"))}`);
    }
    const rejected = path.endsWith("/on-screen-text") && body.clip_id === "shot-scene-2";
    return Response.json({ passed: !rejected, checker: "fixture", model_ref: "fixture-detector",
      model_digest: DETECTOR, reason_codes: rejected ? ["glyph_detected"] : [] });
  };
  return { calls, approved, objects, fetch: transport as typeof fetch };
}

test("ahead-of-time clips use private, pinned artifacts and reject one scene while reusing the other", { skip: SKIP }, async () => {
  const storyboard = script();
  const tenantId = randomUUID();
  const contentScope = `tenant:${tenantId}`;
  const input = {
    aheadOfTime: true, tenantId, contentScope, overviewLevel: LEVEL,
    script: storyboard, signal: AbortSignal.timeout(90_000),
  };
  const fakes = fakeAdapters();
  const first = await prepareOverviewClips(db, input, ENV, fakes);
  try {
    assert.deepEqual(first.dispositions.map(({ sceneId, outcome }) => ({ sceneId, outcome })), [
      { sceneId: "scene-1", outcome: "approved" }, { sceneId: "scene-2", outcome: "slideshow" },
    ]);
    assert.equal(fakes.approved.size, 1);
    assert.equal(fakes.calls.filter((call) => call.endsWith("vision-clip-review")).length, 1);
    const [row] = await db.select().from(generatedClipAssets).where(eq(generatedClipAssets.contentScope, contentScope));
    assert.equal(row?.gateReceipt.photosensitivity.passed, true);
    assert.equal(row?.gateReceipt.onScreenText.passed, true);
    const composition = composeSlideshowWithApprovedClips({
      requestedMode: "deterministic_plus_generated_clips",
      scenes: storyboard.scenes.map((scene) => ({
        scene, durationMs: scene.durationMs, slideshowFramePath: join(work, `${scene.id}.png`),
      })),
      approvedClips: first.approvedClips,
    });
    assert.deepEqual(composition.insertedClipIds, ["shot-scene-1"]);
    assert.equal(composition.segments.find(({ sceneId }) => sceneId === "scene-2")?.kind, "slideshow_frame");
    // CX10: the inserted clip carries the flash check it passed, read from the
    // stored receipt, so a client can check it before playing the clip.
    const inserted = composition.segments.find(({ kind }) => kind === "generated_clip");
    assert.deepEqual(inserted?.photosensitivity, { passed: true, method: "wcag-2.3.1-decoded", methodVersion: 1 });
  } finally {
    await first.dispose();
  }
  const reused = await prepareOverviewClips(db, input, ENV, fakes);
  try {
    assert.deepEqual(reused.dispositions.map(({ outcome }) => outcome), ["reused", "slideshow"]);
    assert.equal(reused.approvedClips[0]?.fromCache, true);
    // A clip reused from the database reaches the lesson too.
    const reusedComposition = composeSlideshowWithApprovedClips({
      requestedMode: "deterministic_plus_generated_clips",
      scenes: storyboard.scenes.map((scene) => ({
        scene, durationMs: scene.durationMs, slideshowFramePath: join(work, `${scene.id}.png`),
      })),
      approvedClips: reused.approvedClips,
    });
    assert.deepEqual(reusedComposition.insertedClipIds, ["shot-scene-1"]);
    const [budget] = await db.select().from(videoGenerationBudgetLedger).where(eq(videoGenerationBudgetLedger.tenantId, tenantId));
    assert.equal(Number(budget?.reservedUsd), 0.3);
  } finally {
    await reused.dispose();
  }
});

test("held and on-demand overviews skip model, storage, and budget before the first side effect", { skip: SKIP }, async () => {
  const tenantId = randomUUID();
  const input = {
    aheadOfTime: true, tenantId, contentScope: `tenant:${tenantId}`, overviewLevel: LEVEL,
    script: script(), signal: AbortSignal.timeout(10_000),
  };
  const fakes = fakeAdapters();
  for (const [args, env] of [[input, { ...ENV, AIVO_MODEL_KILL_SWITCH: "aivo-tts,aivo-video" }],
    [{ ...input, aheadOfTime: false }, ENV]] as const) {
    const result = await prepareOverviewClips(db, args, env, fakes);
    assert.deepEqual(result.approvedClips, []);
    await result.dispose();
  }
  assert.deepEqual(fakes.calls, []);
  assert.equal(fakes.approved.size, 0);
  assert.deepEqual(await db.select().from(videoGenerationBudgetLedger)
    .where(eq(videoGenerationBudgetLedger.tenantId, tenantId)), []);
});

test("an ahead-of-time request never upgrades an existing on-demand job", { skip: SKIP }, async () => {
  const storyboard = script();
  const tenantId = randomUUID();
  const [asset] = await db.insert(lessonExplainerAssets).values({
    schemaVersion: storyboard.schemaVersion, lessonContentHash: storyboard.lessonContentHash,
    profileFingerprint: clipHash("fixture"), cacheKey: clipHash(storyboard.lessonContentHash),
    lessonTemplateId: storyboard.lessonTemplateId, tutorSlug: storyboard.tutorSlug,
    skillCode: storyboard.skillCode, durationMs: storyboard.totalDurationMs,
    composerVersion: storyboard.composerVersion, storyboard, format: "expanded",
  }).returning();
  const regular = await requestExplainerRender(db, { assetId: asset!.id, tenantId });
  const prewarm = await requestExplainerRender(db, { assetId: asset!.id, tenantId, aheadOfTime: true, overviewLevel: LEVEL });
  assert.ok(regular.status === "queued" && prewarm.status === "queued");
  assert.equal(prewarm.jobId, regular.jobId);
  const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, regular.jobId));
  assert.equal(job?.aheadOfTime, false);
  assert.equal(job?.overviewLevel, null);
});

test("worker sends a held ahead-of-time job directly through deterministic rendering", { skip: SKIP }, async () => {
  const storyboard = script();
  const tenantId = randomUUID();
  const workerId = randomUUID();
  const [asset] = await db.insert(lessonExplainerAssets).values({
    schemaVersion: storyboard.schemaVersion, lessonContentHash: storyboard.lessonContentHash,
    profileFingerprint: clipHash("fixture"), cacheKey: clipHash(storyboard.lessonContentHash),
    lessonTemplateId: storyboard.lessonTemplateId, tutorSlug: storyboard.tutorSlug,
    skillCode: storyboard.skillCode, durationMs: storyboard.totalDurationMs,
    composerVersion: storyboard.composerVersion, storyboard, format: "expanded",
  }).returning();
  const pending = await requestExplainerRender(db, {
    assetId: asset!.id, tenantId, aheadOfTime: true, overviewLevel: LEVEL,
  });
  assert.ok(pending.status === "queued");
  const [persisted] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, pending.jobId));
  assert.equal(persisted?.aheadOfTime, true);
  assert.deepEqual(persisted?.overviewLevel, LEVEL);
  const modes: unknown[] = [];
  const result = await runRenderWorkerOnce(db, {
    workerId, leaseMs: 10_000, storage: localExplainerMediaStorage(join(work, "rendered")),
    videoEnv: { ...ENV, AIVO_MODEL_KILL_SWITCH: "aivo-video" },
    prepareClips: async () => assert.fail("the killed model must skip all clip preparation"),
    claimJob: async () => {
      const [claimed] = await db.update(lessonExplainerRenderJobs)
        .set({ status: "running", leaseOwner: workerId, attempts: 1 })
        .where(eq(lessonExplainerRenderJobs.id, pending.jobId)).returning();
      return claimed ?? null;
    },
    render: async (_script, options) => {
      modes.push(options.explainerMode);
      assert.equal(options.approvedClips, undefined);
      return {
        rendererVersion: RENDERER_VERSION, ffmpegVersion: "fixture",
        narration: NARRATION_ENGINE,
        timeline: { plannedDurationMs: 180_000, encodedDurationMs: 180_000, scenes: [], language: "en" },
        artifacts: [], outDir: await mkdtemp(join(work, "slideshow-only-")),
        qc: {
          version: "render-qc/1", passed: true, checks: [], narrationProvider: "libflite",
          measurements: { speechSegments: 0, meanVolumeDb: null, probedDurationMs: null },
        },
        timings: { narrationMs: 0, encodeMs: 0, framesMs: 0, qcMs: 0, totalMs: 1 },
      };
    },
  });
  assert.equal(result, "ready");
  assert.deepEqual(modes, ["deterministic_video"]);
  const [done] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, pending.jobId));
  assert.equal((done?.qcReport as { containsGeneratedClips: boolean }).containsGeneratedClips, false);
});

/** Mock only the signer/verifier CLI. FFmpeg, BMFF parsing, checksums and storage remain real. */
async function c2paFixture(): Promise<C2paSigningOptions> {
  const toolPath = join(work, "fixture-c2patool");
  const certificatePath = join(work, "fixture-leaf.pem");
  const privateKeyPath = join(work, "fixture-leaf-key.pem");
  const trustAnchorsPath = join(work, "fixture-root.pem");
  for (const [cert, key, ca] of [
    [certificatePath, privateKeyPath, "FALSE"],
    [trustAnchorsPath, join(work, "fixture-root-key.pem"), "TRUE"],
  ]) {
    await runProcess("openssl", [
      "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
      "-days", "1", "-subj", "/CN=Lesson video integration fixture",
      "-addext", `basicConstraints=critical,CA:${ca}`, "-out", cert!, "-keyout", key!,
    ], { timeoutMs: 10_000 });
  }
  await writeFile(toolPath, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--version")) {
  console.log("c2patool 0.29.0");
} else if (args.includes("--manifest")) {
  const manifestArg = args.indexOf("--manifest");
  const source = args[manifestArg - 1];
  const configured = JSON.parse(fs.readFileSync(args[manifestArg + 1], "utf8"));
  if (configured.sign_cert !== ${JSON.stringify(certificatePath)}) process.exit(3);
  const payload = Buffer.from("fixture-only JUMBF");
  const jumb = Buffer.alloc(8 + payload.length);
  jumb.writeUInt32BE(jumb.length, 0);
  jumb.write("jumb", 4);
  payload.copy(jumb, 8);
  const uuid = Buffer.alloc(8 + 37 + jumb.length);
  uuid.writeUInt32BE(uuid.length, 0);
  uuid.write("uuid", 4);
  Buffer.from("d8fec3d61b0e483c92975828877ec481", "hex").copy(uuid, 8);
  uuid.write("manifest\\0", 28);
  jumb.copy(uuid, 45);
  fs.writeFileSync(args[args.indexOf("--output") + 1], Buffer.concat([fs.readFileSync(source), uuid]));
} else if (args.includes("--certs")) {
  process.stdout.write(fs.readFileSync(${JSON.stringify(certificatePath)}));
} else if (args.includes("trust") && args[args.indexOf("--trust_anchors") + 1] === ${JSON.stringify(trustAnchorsPath)}) {
  console.log(JSON.stringify({
    active_manifest: "fixture", validation_state: "Trusted", validation_status: [],
    validation_results: { activeManifest: { failure: [], success: [
      { code: "claimSignature.validated" }, { code: "assertion.bmffHash.match" },
      { code: "signingCredential.trusted" },
    ] } },
  }));
} else {
  process.exit(4);
}
`, { mode: 0o700 });
  return { toolPath, certificatePath, privateKeyPath, trustAnchorsPath };
}

test("worker assembles and delivers signed mixed renditions with approved motion and deterministic fallback", { skip: SKIP }, async () => {
  const storyboard = script();
  const tenantId = randomUUID();
  const workerId = randomUUID();
  const [asset] = await db.insert(lessonExplainerAssets).values({
    schemaVersion: storyboard.schemaVersion, lessonContentHash: storyboard.lessonContentHash,
    profileFingerprint: clipHash("fixture"), cacheKey: clipHash(storyboard.lessonContentHash),
    lessonTemplateId: storyboard.lessonTemplateId, tutorSlug: storyboard.tutorSlug,
    skillCode: storyboard.skillCode, durationMs: storyboard.totalDurationMs,
    composerVersion: storyboard.composerVersion, storyboard, format: "expanded",
  }).returning();
  const pending = await requestExplainerRender(db, {
    assetId: asset!.id, tenantId, aheadOfTime: true, overviewLevel: LEVEL,
  });
  assert.ok(pending.status === "queued");
  const c2pa = await c2paFixture();
  const audio = join(work, "synthetic-narration.wav");
  await runProcess("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000",
    "-t", "6", "-ac", "1", "-c:a", "pcm_s16le", audio,
  ], { timeoutMs: 10_000 });
  const storage = localExplainerMediaStorage(join(work, "signed-rendered"));
  const fakes = fakeAdapters();
  const result = await runRenderWorkerOnce(db, {
    workerId, leaseMs: 10_000, storage, videoEnv: ENV,
    prepareClips: (store, input, env) => prepareOverviewClips(store, input, env, fakes),
    claimJob: async () => {
      const [claimed] = await db.update(lessonExplainerRenderJobs)
        .set({ status: "running", leaseOwner: workerId, attempts: 1 })
        .where(eq(lessonExplainerRenderJobs.id, pending.jobId)).returning();
      return claimed ?? null;
    },
    renderOptions: {
      c2pa,
      narrationProvider: {
        id: "synthetic-fixture", supportedLanguages: ["en"],
        supportsLanguage: (locale) => locale === "en",
        describeEngine: () => NARRATION_ENGINE,
        synthesizeToWav: async ({ outWavPath }) => {
          await copyFile(audio, outWavPath);
          return { wavPath: outWavPath, engine: NARRATION_ENGINE };
        },
      },
    },
  });
  assert.equal(result, "ready");
  const [done] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, pending.jobId));
  const qc = done?.qcReport as {
    containsGeneratedClips: boolean;
    clipComposition: { insertedClipIds: string[] };
    clipDispositions: Array<{ sceneId: string; outcome: string }>;
    c2paRenditionManifestDigests: Record<string, string>;
  };
  assert.equal(qc.containsGeneratedClips, true);
  assert.deepEqual(qc.clipComposition.insertedClipIds, ["shot-scene-1"]);
  assert.equal(qc.clipDispositions.find((item) => item.sceneId === "scene-2")?.outcome, "slideshow");
  const descriptorInput = { assetId: asset!.id, tenantId, lessonSessionId: randomUUID(), request: false };
  const available = await renderInfoFor(db, { ...descriptorInput, env: ENV });
  assert.equal(available.playbackMode, "encoded_video");
  const mp4 = available.media?.find((rendition) => rendition.kind === "mp4");
  const low = available.media?.find((rendition) => rendition.kind === "low_data_mp4");
  assert.equal(mp4?.containsGeneratedClips, true);
  assert.equal(low?.containsGeneratedClips, true);
  assert.equal(available.media?.find((rendition) => rendition.kind === "captions")?.containsGeneratedClips, false);
  for (const rendition of [mp4, low]) {
    assert.ok(rendition?.bytes && rendition.checksum);
    const key = `explainer-media/${asset!.id}/${pending.jobId}/${rendition.kind}.mp4`;
    const object = await storage.getRange(key, 0, rendition.bytes - 1);
    assert.ok(object);
    assert.equal(rendition.checksum, `sha256:${clipHash(object.body)}`);
    const delivered = join(work, `delivered-${rendition.kind}.mp4`);
    await writeFile(delivered, object.body);
    assert.equal(await embeddedC2paManifestDigest(delivered), qc.c2paRenditionManifestDigests[rendition.kind]);
  }
  const isGeneratedBlue = async (atSeconds: string) => {
    const bytes: Buffer[] = [];
    await runProcess("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-ss", atSeconds, "-i", join(work, "delivered-mp4.mp4"),
      "-vf", "scale=1:1,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "pipe:1",
    ], { timeoutMs: 10_000, onStdoutChunk: (chunk) => { bytes.push(chunk); } });
    const pixel = Buffer.concat(bytes);
    assert.equal(pixel.length, 3);
    return pixel[0]! < 120 && pixel[2]! - pixel[0]! > 50;
  };
  assert.equal(await isGeneratedBlue("8"), true, "the approved clip contributes actual video frames");
  assert.equal(await isGeneratedBlue("12.5"), false, "the approved scene returns to its deterministic frame");
  assert.equal(await isGeneratedBlue("15"), false, "the rejected scene retains only its deterministic frame");
  const held = await renderInfoFor(db, {
    ...descriptorInput, env: { ...ENV, AIVO_MODEL_KILL_SWITCH: "aivo-video" },
  });
  assert.equal(held.playbackMode, "storyboard_client_tts");
  assert.equal(held.media, undefined);
});
