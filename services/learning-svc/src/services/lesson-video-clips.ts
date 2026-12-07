import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ClipGateCheck,
  ClipGateReceipt,
  OverviewLevelInput,
  OverviewShotListWire,
  VideoClipJobRequestWire,
} from "@aivo/aivo-intelligence-contracts";
import {
  clipGateReceiptSchema,
  clipGateReceiptWireSchema,
  overviewLevelInputSchema,
  overviewShotListWireSchema,
  shotReviewVerdictWireSchema,
  videoClipJobStatusWireSchema,
} from "@aivo/aivo-intelligence-contracts/schema";
import {
  getGeneratedClipAsset,
  reserveVideoGenerationBudget,
  storeGeneratedClipAsset,
  type Database,
  type ScopedGeneratedClipKey,
} from "@aivo/db";
import type { ApprovedGeneratedClip, ExpandedExplainerScript, GeneratedClipGateReceipt } from "@aivo/lesson-media";
import { checkClipPhotosensitivity, validateGeneratedClipSpec } from "@aivo/lesson-media-render";
import { internalSenderSecret } from "@aivo/security";
import { effectiveLessonScriptModeForTenant } from "./lesson-script-mode.js";
import {
  clipHash, clipObjectKey, clipObjectUri, clipScenes, privateClipObjects, renderClipKeyframe,
  sampleClipFrames, verifyMp4, WAN_FRAME_RATE, type ClipObjects, type EligibleClipScene,
} from "./lesson-video-clip-assets.js";
import { requestsGeneratedClips } from "./lesson-video-clip-policy.js";

const DIGEST = /^sha256:[a-f0-9]{64}$/;
const CLIP_POLICY = "lesson-video-gates/1";
const MAX_RESPONSE_BYTES = 128 * 1024;
const FIXED_NEGATIVE = "no text, no letters, no numbers, no logos, no realistic faces, no flashing";
const MAX_SHOT_WALL_TIME_MS = 300_000;
const DURATION_MS = 5_000;
/** Frames the worker renders per clip; the flash check reads every one. */
const CLIP_FRAME_COUNT = 81;
/** The flash checker id, `<method>/v<version>` (lesson-media-render CHECKER). */
const FLASH_CHECKER = /^(?<method>[a-z0-9][a-z0-9.-]*)\/v(?<version>[1-9][0-9]*)$/;

type EnvSource = Record<string, string | undefined>;
type Shot = OverviewShotListWire["shots"][number];
type Scope = {
  tenant_id: string;
  overview_id: string;
  locale: string;
  level: { delivery_level: string; reading_demand: string | null; source: "lesson_cell" };
  lesson_script_mode: "llm_required" | "llm_preferred" | "llm_test_bridge";
};

export interface PrepareOverviewClipsInput {
  aheadOfTime: boolean;
  tenantId: string | null;
  contentScope: string;
  overviewLevel: OverviewLevelInput | null;
  script: ExpandedExplainerScript;
  signal: AbortSignal;
}

export interface PreparedOverviewClips {
  approvedClips: ApprovedGeneratedClip[];
  dispositions: Array<{ sceneId: string; outcome: "approved" | "reused" | "slideshow"; reason?: string }>;
  dispose(): Promise<void>;
}

export interface OverviewClipDependencies {
  objects?: ClipObjects;
  fetch?: typeof fetch;
  photosensitivity?: typeof checkClipPhotosensitivity;
}

type Config = {
  bucket: string;
  weights: string;
  lora: string;
  dailyCapUsd: number;
  shotCostUsd: number;
  origin: string;
  token: string;
};

function configOf(env: EnvSource): Config | null {
  const origin = env.AI_SVC_URL?.trim();
  const bucket = env.AIVO_VIDEO_CLIP_BUCKET?.trim();
  const weights = env.AIVO_VIDEO_ARTIFACT_DIGEST ?? "";
  const lora = env.AIVO_VIDEO_LORA_DIGEST ?? "";
  const dailyCapUsd = Number(env.AIVO_VIDEO_DAILY_BUDGET_USD);
  const shotCostUsd = Number(env.AIVO_VIDEO_ESTIMATED_SHOT_COST_USD);
  const token = internalSenderSecret("INTERNAL_AI_TOKEN", env);
  if (!origin || !bucket || !token || !DIGEST.test(weights) || !DIGEST.test(lora)
    || weights === `sha256:${"0".repeat(64)}` || lora === `sha256:${"0".repeat(64)}`
    || !Number.isFinite(dailyCapUsd) || dailyCapUsd <= 0
    || !Number.isFinite(shotCostUsd) || shotCostUsd <= 0) return null;
  try {
    clipObjectUri(bucket, "keyframes", "a".repeat(64));
    const url = new URL(origin);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash
      || url.pathname !== "/") return null;
    return { origin: url.origin, token, bucket, weights, lora, dailyCapUsd, shotCostUsd };
  } catch {
    return null;
  }
}

function permitted(env: EnvSource, signal: AbortSignal): void {
  signal.throwIfAborted();
  if (!requestsGeneratedClips(env)) throw new Error("clip_generation_disabled");
}

async function post(
  transport: typeof fetch,
  config: Config,
  env: EnvSource,
  tenantId: string,
  endpoint: string,
  body: unknown,
  signal: AbortSignal,
): Promise<unknown> {
  permitted(env, signal);
  const response = await transport(config.origin + endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Auth": config.token,
      "X-Tenant-Id": tenantId,
    },
    body: JSON.stringify(body),
    signal,
    redirect: "error",
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("clip_service_unavailable");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      total += item.value.byteLength;
      if (total > MAX_RESPONSE_BYTES) throw new Error("clip_response_oversized");
      chunks.push(item.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
}

function scopedKey(
  scope: Scope, script: ExpandedExplainerScript, contentScope: string,
  shot: Shot, prompt: string, config: Config,
): ScopedGeneratedClipKey {
  const hash = clipHash(JSON.stringify([
    CLIP_POLICY, script.lessonContentHash, script.composerVersion, shot.scene_id, shot.keyframe_ref,
    shot.seed, prompt, scope.level.reading_demand, config.weights, config.lora, scope.lesson_script_mode,
  ]));
  return {
    contentScope, objectiveCode: script.skillCode, deliveryLevel: scope.level.delivery_level,
    locale: scope.locale.toLowerCase(), scriptHash: `sha256:${hash}`, modelSlug: "aivo-video",
  };
}

function modelGate(value: unknown): ClipGateCheck {
  const check = clipGateReceiptWireSchema.options[0].shape.frame_safety.parse(value);
  if (!check.passed || check.reason_codes.length || !check.model_ref || !check.model_digest) {
    throw new Error("clip_model_gate_rejected");
  }
  return {
    passed: true, checker: check.checker, modelRef: check.model_ref,
    modelDigest: check.model_digest, reasonCodes: [],
  };
}

function responseFields(data: unknown, fields: string[]): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)
    || Object.keys(data).length !== fields.length || !fields.every((field) => Object.hasOwn(data, field))) {
    throw new Error("clip_response_shape_invalid");
  }
  return data as Record<string, unknown>;
}

function toRendererClip(
  key: ScopedGeneratedClipKey, shot: Shot, scene: EligibleClipScene, prompt: string,
  path: string, checksum: string, stored: ClipGateReceipt, fromCache: boolean,
): ApprovedGeneratedClip {
  const { contentScope: _contentScope, ...cacheKey } = key;
  const receipts = [
    stored.frameSafety, stored.depiction, stored.onScreenText, stored.visionReview, stored.photosensitivity,
  ] as const;
  const checks = [
    "frame_safety_classification", "no_realistic_people_or_children_faces",
    "on_screen_text_script_match", "ws9_vision_review_agent", "photosensitivity_flash_check",
  ] as const;
  if (!stored.passed || stored.clipId !== shot.shot_id) throw new Error("clip_receipt_mismatch");
  // CX10: the renderer inserts a clip only when its receipt carries a passed
  // flash check. The stored receipt holds the result of the per-pixel file
  // check run on all CLIP_FRAME_COUNT frames before the clip was stored, so
  // it is carried over as the fifth check, never assumed.
  const flash = stored.photosensitivity;
  const flashMethod = FLASH_CHECKER.exec(flash?.checker ?? "");
  if (flash?.passed !== true || !flashMethod?.groups) throw new Error("clip_receipt_mismatch");
  const gateReceipt: GeneratedClipGateReceipt = {
    clipId: shot.shot_id, cacheKey, passed: true, checkedAt: new Date().toISOString(), sampledFrameCount: 4,
    checks: checks.map((check, i) => ({ check, passed: receipts[i]!.passed, detail: receipts[i]!.checker })),
    safetyClassifierVersion: stored.frameSafety.modelRef ?? stored.frameSafety.checker,
    visionReviewerModelId: stored.visionReview.modelRef ?? stored.visionReview.checker,
    visionReviewerVerdict: "approved", rejectionReasons: [],
    photosensitivity: {
      passed: true,
      method: flashMethod.groups.method!,
      methodVersion: Number(flashMethod.groups.version),
      analyzedFrameCount: CLIP_FRAME_COUNT,
      failures: [...flash.reasonCodes],
    },
  };
  const spec = {
    clipId: shot.shot_id, sceneId: shot.scene_id, objectiveCode: key.objectiveCode,
    deliveryLevel: key.deliveryLevel, locale: key.locale, durationSec: shot.duration_s,
    scriptDerivedPrompt: prompt, sourceSceneFactRefs: scene.scene.lessonFactRefs,
    containsPersonalData: false as const, cacheKey, modelSlug: key.modelSlug,
  };
  if (!validateGeneratedClipSpec(spec).valid) throw new Error("clip_spec_rejected");
  return { spec, videoPath: path, checksum, durationMs: DURATION_MS, gateReceipt, fromCache };
}

/**
 * Returns only bytes bearing the expected model/adapter pins and five passing
 * checks. The final MP4 receives its C2PA manifest during assembly, separately
 * from the immutable receipt for these raw clip bytes.
 */
export async function prepareOverviewClips(
  db: Database, input: PrepareOverviewClipsInput,
  env: EnvSource = process.env, dependencies: OverviewClipDependencies = {},
): Promise<PreparedOverviewClips> {
  const prepared: PreparedOverviewClips = { approvedClips: [], dispositions: [], dispose: async () => undefined };
  const level = overviewLevelInputSchema.safeParse(input.overviewLevel);
  if (!input.aheadOfTime || !requestsGeneratedClips(env) || !input.tenantId || input.signal.aborted || !level.success
    || input.script.purpose !== "preview" || !DIGEST.test(input.script.lessonContentHash)
    || !["global", `tenant:${input.tenantId}`].includes(input.contentScope)
    || input.script.skillCode.length > 128) return prepared;
  const tenantId = input.tenantId;
  const mode = effectiveLessonScriptModeForTenant(tenantId, env);
  if (mode === "authored_only") return prepared;
  const scenes = clipScenes(input.script.scenes);
  const config = configOf(env);
  if (!scenes.length || !config) return prepared;
  const scope: Scope = {
    tenant_id: tenantId,
    overview_id: `sha256:${clipHash(JSON.stringify([input.script.lessonContentHash, input.script.composerVersion, level.data]))}`,
    locale: input.script.locale,
    level: { delivery_level: level.data.deliveryLevel, reading_demand: level.data.readingDemand, source: "lesson_cell" },
    lesson_script_mode: mode,
  };
  const transport = dependencies.fetch ?? fetch;
  const photoGate = dependencies.photosensitivity ?? checkClipPhotosensitivity;
  let work: string | undefined;
  try {
    const objects = dependencies.objects ?? privateClipObjects(config.bucket, env);
    const proposal = overviewShotListWireSchema.parse(await post(
      transport, config, env, tenantId, "/api/ai/lesson-video/shots/list",
      { ...scope, scenes: scenes.map(({ options }) => options) }, input.signal,
    ));
    if (proposal.overview_id !== scope.overview_id) return prepared;
    const byScene = new Map(scenes.map((scene) => [scene.options.scene_id, scene]));
    const seen = new Set<string>();
    work = await mkdtemp(join(tmpdir(), "aivo-gated-clips-"));
    const ownedDir = work;
    prepared.dispose = () => rm(ownedDir, { recursive: true, force: true });
    for (const [index, shot] of proposal.shots.entries()) {
      if (input.signal.aborted || !requestsGeneratedClips(env)) break;
      const scene = byScene.get(shot.scene_id);
      if (!scene || seen.has(shot.scene_id)
        || scene.options.keyframe_ref !== shot.keyframe_ref
        || !scene.options.templates.includes(shot.template) || !scene.options.motions.includes(shot.motion)
        || !shot.subjects.every((subject) => scene.options.subjects.includes(subject))) continue;
      seen.add(shot.scene_id);
      const signal = AbortSignal.any([input.signal, AbortSignal.timeout(MAX_SHOT_WALL_TIME_MS)]);
      try {
        const review = responseFields(await post(
          transport, config, env, tenantId, "/api/ai/lesson-video/shots/review",
          { ...scope, scene: scene.options, shot }, signal,
        ), ["verdict", "prompt"]);
        const verdict = shotReviewVerdictWireSchema.parse(review.verdict);
        const prompt = review.prompt;
        if (!verdict.approved || verdict.shot_id !== shot.shot_id || typeof prompt !== "string"
          || !prompt.trim() || prompt.length > 1_000 || verdict.reasons.length) {
          throw new Error("shot_review_rejected");
        }
        const key = scopedKey(scope, input.script, input.contentScope, shot, prompt, config);
        const localPath = join(work, `clip-${index}.mp4`);
        const cached = await getGeneratedClipAsset(db, key);
        permitted(env, signal);
        if (cached) {
          const digest = cached.checksum.replace(/^sha256:/, "");
          if (cached.storageKey !== clipObjectKey("approved", digest) || cached.durationMs !== DURATION_MS) {
            throw new Error("clip_cache_metadata_invalid");
          }
          const bytes = await objects.readApproved(digest, signal);
          verifyMp4(bytes, digest);
          await writeFile(localPath, bytes);
          prepared.approvedClips.push(toRendererClip(
            key, shot, scene, prompt, localPath, cached.checksum, cached.gateReceipt, true,
          ));
          prepared.dispositions.push({ sceneId: shot.scene_id, outcome: "reused" });
          continue;
        }
        const frame = await renderClipKeyframe(scene.svg, work, index, signal);
        const frameDigest = clipHash(frame);
        const budget = await reserveVideoGenerationBudget(db, {
          tenantId, dailyCapUsd: config.dailyCapUsd, estimatedCostUsd: config.shotCostUsd,
        });
        if (!budget.allowed) throw new Error(budget.reason);
        permitted(env, signal);
        await objects.putKeyframe(frame, frameDigest, signal);
        const request: VideoClipJobRequestWire = {
          model: "aivo-video", variant: "i2v-a14b", steps: 4, frames: CLIP_FRAME_COUNT, resolution: "832x480", seed: shot.seed,
          prompt, negative_prompt: FIXED_NEGATIVE,
          keyframe: { uri: clipObjectUri(config.bucket, "keyframes", frameDigest), sha256: frameDigest },
        };
        const response = responseFields(await post(
          transport, config, env, tenantId, "/api/ai/v1/video/clips", { shots: [request] }, signal,
        ), ["results"]);
        if (!Array.isArray(response.results) || response.results.length !== 1) {
          throw new Error("clip_response_shape_invalid");
        }
        const result = responseFields(response.results[0], ["index", "job", "error"]);
        if (result.index !== 0 || result.error !== null || result.job === null) throw new Error("clip_job_unverified");
        const status = videoClipJobStatusWireSchema.parse(result.job);
        if (status.status !== "succeeded" || status.weights_digest !== config.weights
          || status.lora_digest !== config.lora || status.artifact.fps !== WAN_FRAME_RATE) {
          throw new Error("clip_job_unverified");
        }
        const digest = status.artifact.sha256;
        if (status.artifact.uri !== clipObjectUri(config.bucket, "quarantine", digest)) {
          throw new Error("clip_quarantine_location_invalid");
        }
        permitted(env, signal);
        const mp4 = await objects.readQuarantine(digest, signal);
        verifyMp4(mp4, digest);
        await writeFile(localPath, mp4);
        const frames = await sampleClipFrames(localPath, work, index, signal);
        const gateInput = { clip_id: shot.shot_id, frames };
        const [frameSafety, depiction, onScreenText, flashes] = await Promise.all([
          post(transport, config, env, tenantId, "/api/ai/lesson-video/gates/frame-safety", gateInput, signal).then(modelGate),
          post(transport, config, env, tenantId, "/api/ai/lesson-video/gates/depiction", gateInput, signal).then(modelGate),
          post(transport, config, env, tenantId, "/api/ai/lesson-video/gates/on-screen-text", gateInput, signal).then(modelGate),
          photoGate(localPath, { signal }),
        ]);
        if (!flashes.passed || flashes.frameCount !== CLIP_FRAME_COUNT) throw new Error("clip_photosensitivity_rejected");
        const { checker, modelRef, modelDigest, reasonCodes } = flashes;
        const narration = scene.scene.cues.map((cue) => cue.text).join(" ");
        const visionReview = modelGate(await post(
          transport, config, env, tenantId, "/api/ai/redteam/vision-clip-review",
          {
            ...gateInput, tenant_id: tenantId, stage: "vision_clip_review",
            lesson_narration: narration, lesson_script_mode: mode,
          }, signal,
        ));
        const receipt: ClipGateReceipt = clipGateReceiptSchema.parse({
          clipId: shot.shot_id, passed: true, frameSafety, depiction, onScreenText, visionReview,
          photosensitivity: { passed: true, checker, modelRef, modelDigest, reasonCodes },
          c2paManifestDigest: null,
        });
        const checksum = `sha256:${digest}`;
        const clip = toRendererClip(key, shot, scene, prompt, localPath, checksum, receipt, false);
        permitted(env, signal);
        await objects.putApproved(mp4, digest, signal);
        permitted(env, signal);
        const saved = await storeGeneratedClipAsset(db, key, {
          storageKey: clipObjectKey("approved", digest), checksum, durationMs: DURATION_MS, gateReceipt: receipt,
        });
        if (!saved) throw new Error("clip_cache_publication_conflict");
        prepared.approvedClips.push(clip);
        prepared.dispositions.push({ sceneId: shot.scene_id, outcome: "approved" });
      } catch (error) {
        const safe = error instanceof Error && /^(clip|shot)_[a-z_]+$/.test(error.message);
        prepared.dispositions.push({ sceneId: shot.scene_id, outcome: "slideshow",
          reason: safe ? error.message : "clip_pipeline_failed" });
      }
    }
    if (!requestsGeneratedClips(env) || input.signal.aborted) prepared.approvedClips = [];
    return prepared;
  } catch {
    if (work) await prepared.dispose().catch(() => undefined);
    prepared.approvedClips = [];
    return prepared;
  }
}
