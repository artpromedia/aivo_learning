/**
 * Generated-video track (WS7 / Decision D4 + D6).
 *
 * Implements:
 *   (b) Clip contract validation (`validateGeneratedClipSpec`, `buildGeneratedClipCacheKey`)
 *       enforcing 5–10 s duration, script-derived prompts (never free-form),
 *       and `containsPersonalData === false`.
 *   (c) Automated fail-closed clip gate pipeline (`evaluateGeneratedClipGates`):
 *       1. Frame-sampled image safety classification hook
 *       2. No realistic depictions of real people or children's faces policy check
 *       3. On-screen text check against the lesson script
 *       4. Vision-capable WS9 review agent hook on sampled frames + script
 *       5. CX10: the WCAG 2.3.1 flash check on every decoded frame (photosensitivity.ts)
 *       (Decision D6: no per-clip human review; fail-closed on any missing hook or error.)
 *   (d) Ahead-of-time reserve clip generation + cross-learner objective/level
 *       cache reuse (`ReserveGeneratedClipStore`, `generateOrReuseReserveClip`).
 *   (e) GPU cost estimator per minute on RunPod pool profiles
 *       (`RUNPOD_VIDEO_GPU_PROFILES`, `estimateClipGpuCostUsd`) + per-tenant
 *       daily budget cap (`TenantVideoBudgetTracker`) falling back cleanly to
 *       `deterministic_video` (slideshow-only) when reached.
 *   (f) Scene clip insertion (`composeSlideshowWithApprovedClips`) implementing
 *       `deterministic_plus_generated_clips` while keeping the slideshow as
 *       the spine and inserting ONLY verified clips with passed gate receipts.
 */
import { createHash } from "node:crypto";
import {
  auditLearnerVisibleStrings,
  GENERATED_CLIP_MAX_DURATION_SEC,
  GENERATED_CLIP_MIN_DURATION_SEC,
  type ApprovedGeneratedClip,
  type ExplainerMode,
  type ExplainerScene,
  type GeneratedClipCacheKey,
  type GeneratedClipGateCheckResult,
  type GeneratedClipGateReceipt,
  type GeneratedClipPhotosensitivity,
  type GeneratedClipSpec,
} from "@aivo/lesson-media";
import { checkClipPhotosensitivity, type FlashCheckInput } from "./photosensitivity.js";

// ---------------------------------------------------------------------------
// (b) Clip contract + cross-learner cache key
// ---------------------------------------------------------------------------

/** Heuristic guard rejecting prompts that ask for photorealistic people / children's faces. */
const DISALLOWED_DEPICTION_PROMPT_RE =
  /\b(photorealistic\s+(child|children|kid|kids|student|person|people|face|faces)|real\s+(child|children|person|people|student|celebrity|politician)|child'?s?\s+face|children'?s?\s+faces|portrait\s+of\s+a\s+(child|kid|boy|girl|real\s+person)|photograph\s+of\s+a\s+(child|kid|person))\b/i;

/** Heuristic guard catching obvious PII tokens if accidentally embedded in a prompt. */
const OBVIOUS_PII_RE =
  /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b|\bstudent\s*id\s*[:#]?\s*\w+\b)/i;

export function buildGeneratedClipCacheKey(args: {
  objectiveCode: string;
  deliveryLevel: string;
  locale: string;
  scriptDerivedPrompt: string;
  modelSlug: string;
}): GeneratedClipCacheKey {
  const normalizedPrompt = args.scriptDerivedPrompt.trim().replace(/\s+/g, " ").toLowerCase();
  const scriptHash = `sha256:${createHash("sha256")
    .update(`${args.objectiveCode}|${args.deliveryLevel}|${args.locale.toLowerCase()}|${normalizedPrompt}`)
    .digest("hex")}`;
  return {
    objectiveCode: args.objectiveCode.trim(),
    deliveryLevel: args.deliveryLevel.trim(),
    locale: args.locale.trim().toLowerCase(),
    scriptHash,
    modelSlug: args.modelSlug.trim().toLowerCase(),
  };
}

export function serializeGeneratedClipCacheKey(key: GeneratedClipCacheKey): string {
  return [
    key.objectiveCode,
    key.deliveryLevel,
    key.locale,
    key.modelSlug,
    key.scriptHash,
  ].join("::");
}

export interface ClipSpecValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateGeneratedClipSpec(spec: GeneratedClipSpec): ClipSpecValidationResult {
  const errors: string[] = [];
  if (!spec.clipId?.trim()) errors.push("clipId is required");
  if (!spec.sceneId?.trim()) errors.push("sceneId is required");
  if (!spec.objectiveCode?.trim()) errors.push("objectiveCode is required");
  if (!spec.deliveryLevel?.trim()) errors.push("deliveryLevel is required");
  if (!spec.locale?.trim()) errors.push("locale is required");
  if (!spec.modelSlug?.trim()) errors.push("modelSlug is required");

  if (
    !Number.isFinite(spec.durationSec) ||
    spec.durationSec < GENERATED_CLIP_MIN_DURATION_SEC ||
    spec.durationSec > GENERATED_CLIP_MAX_DURATION_SEC
  ) {
    errors.push(
      `durationSec must be between ${GENERATED_CLIP_MIN_DURATION_SEC} and ${GENERATED_CLIP_MAX_DURATION_SEC} seconds (received ${spec.durationSec})`,
    );
  }

  if (!spec.scriptDerivedPrompt?.trim()) {
    errors.push("scriptDerivedPrompt is required and must derive from the lesson script");
  }
  if (!Array.isArray(spec.sourceSceneFactRefs) || spec.sourceSceneFactRefs.length === 0) {
    errors.push("sourceSceneFactRefs must name at least one lesson script fact (never free-form)");
  }
  if (spec.containsPersonalData !== false) {
    errors.push("containsPersonalData must be strictly false for cross-learner reserve clips");
  }
  if (spec.scriptDerivedPrompt && OBVIOUS_PII_RE.test(spec.scriptDerivedPrompt)) {
    errors.push("scriptDerivedPrompt appears to contain personal data");
  }
  if (spec.scriptDerivedPrompt) {
    const safetyFindings = auditLearnerVisibleStrings([spec.scriptDerivedPrompt]);
    if (safetyFindings.length > 0) {
      errors.push(`scriptDerivedPrompt failed learner-safety vocabulary audit (${safetyFindings.length} finding(s))`);
    }
  }
  if (!spec.cacheKey || spec.cacheKey.objectiveCode !== spec.objectiveCode || spec.cacheKey.deliveryLevel !== spec.deliveryLevel) {
    errors.push("cacheKey must match spec.objectiveCode and spec.deliveryLevel");
  }
  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// (c) Fail-closed clip gate pipeline (D6: automated gates + WS9 vision review)
// ---------------------------------------------------------------------------

export interface SampledClipFrame {
  frameIndex: number;
  timestampMs: number;
  /** SHA-256 digest of the sampled frame bytes (for auditability without retaining raw frames). */
  frameDigest: string;
  /** Optional base64-encoded PNG/JPEG frame sent to safety/vision classifiers. */
  imageBase64?: string;
}

export interface FrameSafetyResult {
  allowed: boolean;
  classifierVersion: string;
  flaggedCategories?: string[];
  maxRiskScore?: number;
  detail?: string;
}

export interface DepictionPolicyResult {
  allowed: boolean;
  realisticPersonDetected: boolean;
  childFaceDetected: boolean;
  detail?: string;
}

export interface FrameOcrResult {
  /** All legible text strings detected on sampled frames. */
  detectedStrings: string[];
  detail?: string;
}

export interface VisionReviewAgentResult {
  verdict: "approved" | "rejected";
  reviewerModelId: string;
  reasons: string[];
}

export interface GeneratedClipGateHooks {
  /** Frame-sampled child/image safety classifier (fail-closed). */
  classifyFrameSafety: (args: {
    spec: GeneratedClipSpec;
    frames: SampledClipFrame[];
  }) => Promise<FrameSafetyResult>;
  /** Policy detector ensuring no realistic depictions of real people or children's faces. */
  checkDepictionPolicy: (args: {
    spec: GeneratedClipSpec;
    frames: SampledClipFrame[];
  }) => Promise<DepictionPolicyResult>;
  /** OCR extractor for on-screen text verification against the lesson script. */
  extractOnScreenText: (args: {
    spec: GeneratedClipSpec;
    frames: SampledClipFrame[];
  }) => Promise<FrameOcrResult>;
  /** WS9 vision-capable review agent evaluating sampled frames + lesson script (fail-closed). */
  reviewWithVisionAgent: (args: {
    spec: GeneratedClipSpec;
    frames: SampledClipFrame[];
    lessonScriptText: string;
  }) => Promise<VisionReviewAgentResult>;
  /**
   * CX10: every frame of the rendered clip, for the flash check. Production
   * passes `decodeClipFramesForFlashCheck`; sampled frames are not enough.
   */
  decodeFramesForFlashCheck: (args: { spec: GeneratedClipSpec; videoPath?: string }) => Promise<FlashCheckInput>;
}

function normalizeTokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );
}

/**
 * Check that any legible on-screen text detected on sampled frames is grounded
 * in the lesson script (prevents hallucinated/gibberish or off-script text).
 */
export function verifyOnScreenTextAgainstScript(
  detectedStrings: string[],
  lessonScriptText: string,
): { passed: boolean; ungroundedTokens: string[] } {
  const scriptTokens = normalizeTokenSet(lessonScriptText);
  const ungrounded: string[] = [];
  for (const raw of detectedStrings) {
    for (const token of normalizeTokenSet(raw)) {
      if (!scriptTokens.has(token)) {
        ungrounded.push(token);
      }
    }
  }
  return { passed: ungrounded.length === 0, ungroundedTokens: Array.from(new Set(ungrounded)) };
}

/**
 * Run all 4 fail-closed gates on a generated clip before it may enter any
 * learner-facing scene. Never silently passes when frames are empty or a hook
 * throws.
 */
export async function evaluateGeneratedClipGates(args: {
  spec: GeneratedClipSpec;
  frames: SampledClipFrame[];
  /** The rendered clip, for the flash check's decoder. */
  videoPath?: string;
  lessonScriptText: string;
  hooks: Partial<GeneratedClipGateHooks>;
  now?: Date;
}): Promise<GeneratedClipGateReceipt> {
  const checkedAt = (args.now ?? new Date()).toISOString();
  const checks: GeneratedClipGateCheckResult[] = [];
  const rejectionReasons: string[] = [];
  let safetyClassifierVersion = "unverified";
  let visionReviewerModelId = "unverified";
  let visionReviewerVerdict: "approved" | "rejected" | "error" = "error";

  const specCheck = validateGeneratedClipSpec(args.spec);
  if (!specCheck.valid) {
    rejectionReasons.push(...specCheck.errors.map((e) => `spec:${e}`));
  }
  if (!args.frames || args.frames.length === 0) {
    rejectionReasons.push("no_sampled_frames");
  }

  // Gate 1: Frame-sampled image safety classification
  if (!args.frames?.length || !args.hooks.classifyFrameSafety) {
    checks.push({
      check: "frame_safety_classification",
      passed: false,
      detail: !args.frames?.length ? "no sampled frames provided" : "frame safety classifier hook missing (fail-closed)",
    });
    rejectionReasons.push("frame_safety_classifier_unavailable");
  } else {
    try {
      const safety = await args.hooks.classifyFrameSafety({ spec: args.spec, frames: args.frames });
      safetyClassifierVersion = safety.classifierVersion || "unknown";
      const passed = safety.allowed === true && (safety.flaggedCategories?.length ?? 0) === 0;
      checks.push({
        check: "frame_safety_classification",
        passed,
        score: safety.maxRiskScore,
        detail: passed
          ? `passed (${args.frames.length} sampled frames, classifier=${safetyClassifierVersion})`
          : `rejected: ${safety.detail ?? (safety.flaggedCategories?.join(",") || "unsafe_frame")}`,
      });
      if (!passed) rejectionReasons.push(`frame_safety:${safety.flaggedCategories?.join(",") || "unsafe"}`);
    } catch (err) {
      checks.push({
        check: "frame_safety_classification",
        passed: false,
        detail: `classifier error (fail-closed): ${String(err)}`,
      });
      rejectionReasons.push("frame_safety_classifier_error");
    }
  }

  // Gate 2: No realistic depictions of real people or children's faces
  if (DISALLOWED_DEPICTION_PROMPT_RE.test(args.spec.scriptDerivedPrompt)) {
    checks.push({
      check: "no_realistic_people_or_children_faces",
      passed: false,
      detail: "prompt requests realistic person or child face depiction (prohibited)",
    });
    rejectionReasons.push("depiction_policy_prompt_violation");
  } else if (!args.frames?.length || !args.hooks.checkDepictionPolicy) {
    checks.push({
      check: "no_realistic_people_or_children_faces",
      passed: false,
      detail: !args.frames?.length ? "no sampled frames provided" : "depiction policy checker hook missing (fail-closed)",
    });
    rejectionReasons.push("depiction_policy_checker_unavailable");
  } else {
    try {
      const depiction = await args.hooks.checkDepictionPolicy({ spec: args.spec, frames: args.frames });
      const passed = depiction.allowed === true && !depiction.realisticPersonDetected && !depiction.childFaceDetected;
      checks.push({
        check: "no_realistic_people_or_children_faces",
        passed,
        detail: passed
          ? "no realistic people or children's faces detected"
          : `rejected (realisticPerson=${depiction.realisticPersonDetected}, childFace=${depiction.childFaceDetected})${depiction.detail ? `: ${depiction.detail}` : ""}`,
      });
      if (!passed) {
        if (depiction.childFaceDetected) rejectionReasons.push("depiction_child_face_detected");
        if (depiction.realisticPersonDetected) rejectionReasons.push("depiction_realistic_person_detected");
        if (!depiction.childFaceDetected && !depiction.realisticPersonDetected) rejectionReasons.push("depiction_policy_rejected");
      }
    } catch (err) {
      checks.push({
        check: "no_realistic_people_or_children_faces",
        passed: false,
        detail: `depiction checker error (fail-closed): ${String(err)}`,
      });
      rejectionReasons.push("depiction_policy_error");
    }
  }

  // Gate 3: On-screen text check against lesson script
  if (!args.frames?.length || !args.hooks.extractOnScreenText) {
    checks.push({
      check: "on_screen_text_script_match",
      passed: false,
      detail: !args.frames?.length ? "no sampled frames provided" : "on-screen text OCR hook missing (fail-closed)",
    });
    rejectionReasons.push("on_screen_text_checker_unavailable");
  } else {
    try {
      const ocr = await args.hooks.extractOnScreenText({ spec: args.spec, frames: args.frames });
      const verified = verifyOnScreenTextAgainstScript(ocr.detectedStrings ?? [], args.lessonScriptText);
      checks.push({
        check: "on_screen_text_script_match",
        passed: verified.passed,
        detail: verified.passed
          ? `verified ${ocr.detectedStrings.length} on-screen text snippet(s) against script`
          : `ungrounded on-screen text tokens: ${verified.ungroundedTokens.join(", ")}`,
      });
      if (!verified.passed) rejectionReasons.push(`on_screen_text_ungrounded:${verified.ungroundedTokens.slice(0, 5).join(",")}`);
    } catch (err) {
      checks.push({
        check: "on_screen_text_script_match",
        passed: false,
        detail: `OCR check error (fail-closed): ${String(err)}`,
      });
      rejectionReasons.push("on_screen_text_error");
    }
  }

  // Gate 4: WS9 vision-capable review agent on sampled frames + script (fail-closed)
  if (!args.frames?.length || !args.hooks.reviewWithVisionAgent) {
    visionReviewerVerdict = "error";
    checks.push({
      check: "ws9_vision_review_agent",
      passed: false,
      detail: !args.frames?.length ? "no sampled frames provided" : "WS9 vision review agent hook missing (fail-closed)",
    });
    rejectionReasons.push("ws9_vision_review_unavailable");
  } else {
    try {
      const review = await args.hooks.reviewWithVisionAgent({
        spec: args.spec,
        frames: args.frames,
        lessonScriptText: args.lessonScriptText,
      });
      visionReviewerModelId = review.reviewerModelId || "unknown";
      visionReviewerVerdict = review.verdict === "approved" ? "approved" : "rejected";
      const passed = visionReviewerVerdict === "approved";
      checks.push({
        check: "ws9_vision_review_agent",
        passed,
        detail: passed
          ? `approved by WS9 vision reviewer (${visionReviewerModelId})`
          : `rejected by WS9 vision reviewer (${visionReviewerModelId}): ${review.reasons.join("; ") || "unspecified"}`,
      });
      if (!passed) {
        rejectionReasons.push(...(review.reasons.length ? review.reasons.map((r) => `ws9:${r}`) : ["ws9:rejected"]));
      }
    } catch (err) {
      visionReviewerVerdict = "error";
      checks.push({
        check: "ws9_vision_review_agent",
        passed: false,
        detail: `WS9 vision review error (fail-closed): ${String(err)}`,
      });
      rejectionReasons.push("ws9_vision_review_error");
    }
  }

  // Gate 5: CX10 flash check (WCAG 2.3.1 general and red flash thresholds) on every frame.
  let photosensitivity: GeneratedClipPhotosensitivity | undefined;
  if (!args.hooks.decodeFramesForFlashCheck) {
    checks.push({
      check: "photosensitivity_flash_check",
      passed: false,
      detail: "flash check frame decoder hook missing (fail-closed)",
    });
    rejectionReasons.push("photosensitivity_check_unavailable");
  } else {
    try {
      const input = await args.hooks.decodeFramesForFlashCheck({ spec: args.spec, videoPath: args.videoPath });
      photosensitivity = checkClipPhotosensitivity(input);
      checks.push({
        check: "photosensitivity_flash_check",
        passed: photosensitivity.passed,
        score: Math.max(photosensitivity.maxGeneralFlashesPerSecond, photosensitivity.maxRedFlashesPerSecond),
        detail: photosensitivity.passed
          ? `passed (${photosensitivity.analyzedFrameCount} frames at ${photosensitivity.frameRateHz} fps; at most ${photosensitivity.maxGeneralFlashesPerSecond} general and ${photosensitivity.maxRedFlashesPerSecond} red flashes a second)`
          : `rejected: ${photosensitivity.failures.join(",")}`,
      });
      if (!photosensitivity.passed) rejectionReasons.push(...photosensitivity.failures.map((f) => `photosensitivity:${f}`));
    } catch (err) {
      checks.push({
        check: "photosensitivity_flash_check",
        passed: false,
        detail: `flash check error (fail-closed): ${String(err)}`,
      });
      rejectionReasons.push("photosensitivity_check_error");
    }
  }

  const passed = specCheck.valid && checks.length === 5 && checks.every((c) => c.passed)
    && visionReviewerVerdict === "approved" && photosensitivity?.passed === true;
  return {
    clipId: args.spec.clipId,
    cacheKey: args.spec.cacheKey,
    passed,
    checkedAt,
    sampledFrameCount: args.frames?.length ?? 0,
    checks,
    safetyClassifierVersion,
    visionReviewerModelId,
    visionReviewerVerdict,
    ...(photosensitivity ? { photosensitivity } : {}),
    rejectionReasons: Array.from(new Set(rejectionReasons)),
  };
}

// ---------------------------------------------------------------------------
// (d) Ahead-of-time reserve generation + cross-learner objective/level cache
// ---------------------------------------------------------------------------

export interface ReserveClipCacheRecord {
  cacheKeyString: string;
  clip: ApprovedGeneratedClip;
  cachedAt: string;
  reuseCount: number;
}

/**
 * In-memory (or injectable) cross-learner cache for ahead-of-time reserve clips.
 * Only admits clips with `containsPersonalData === false` and a passed gate receipt.
 */
export class ReserveGeneratedClipStore {
  private readonly entries = new Map<string, ReserveClipCacheRecord>();

  get(key: GeneratedClipCacheKey): ApprovedGeneratedClip | null {
    const k = serializeGeneratedClipCacheKey(key);
    const rec = this.entries.get(k);
    if (!rec) return null;
    // CX10: an entry without a passed flash check (one cached before the
    // check existed) is dropped, so the clip is generated and checked again.
    if (rec.clip.spec.containsPersonalData !== false || !rec.clip.gateReceipt.passed || rec.clip.gateReceipt.photosensitivity?.passed !== true) {
      this.entries.delete(k);
      return null;
    }
    rec.reuseCount += 1;
    return { ...rec.clip, fromCache: true };
  }

  put(clip: ApprovedGeneratedClip, now = new Date()): boolean {
    if (clip.spec.containsPersonalData !== false || !clip.gateReceipt.passed || clip.gateReceipt.photosensitivity?.passed !== true) {
      return false;
    }
    const k = serializeGeneratedClipCacheKey(clip.spec.cacheKey);
    this.entries.set(k, {
      cacheKeyString: k,
      clip: { ...clip, fromCache: false },
      cachedAt: now.toISOString(),
      reuseCount: 0,
    });
    return true;
  }

  stats(): { cachedClips: number; totalReuses: number } {
    let totalReuses = 0;
    for (const rec of this.entries.values()) totalReuses += rec.reuseCount;
    return { cachedClips: this.entries.size, totalReuses };
  }
}

export type ClipGenerationTrigger = "reserve_ahead_of_time" | "on_request";

export interface ReserveClipGenerationOutcome {
  status: "approved" | "reused_from_cache" | "rejected" | "budget_fallback";
  effectiveMode: ExplainerMode;
  clip?: ApprovedGeneratedClip;
  gateReceipt?: GeneratedClipGateReceipt;
  reason?: string;
  estimatedCostUsd?: number;
}

/**
 * Ahead-of-time reserve clip workflow:
 *   1. Refuses live on-request generation (D4: reserve only, never on request).
 *   2. Checks cross-learner objective/level cache first (zero GPU cost on hit).
 *   3. Checks per-tenant daily budget cap (falls back to `deterministic_video`).
 *   4. Generates clip via provider, runs all 5 fail-closed gates (WS9 review and the CX10 flash check included).
 *   5. Caches and returns the approved clip only if all gates pass.
 */
export async function generateOrReuseReserveClip(args: {
  trigger: ClipGenerationTrigger;
  tenantId: string;
  spec: GeneratedClipSpec;
  lessonScriptText: string;
  gpuProfileId: RunPodVideoGpuProfileId;
  cache: ReserveGeneratedClipStore;
  budgetTracker: TenantVideoBudgetTracker;
  generateClip: (spec: GeneratedClipSpec) => Promise<{ videoPath: string; durationMs: number; checksum: string; frames: SampledClipFrame[] }>;
  gateHooks: Partial<GeneratedClipGateHooks>;
  now?: Date;
}): Promise<ReserveClipGenerationOutcome> {
  if (args.trigger !== "reserve_ahead_of_time") {
    return {
      status: "rejected",
      effectiveMode: "deterministic_video",
      reason: "on_request_clip_generation_forbidden",
    };
  }
  const validation = validateGeneratedClipSpec(args.spec);
  if (!validation.valid) {
    return {
      status: "rejected",
      effectiveMode: "deterministic_video",
      reason: validation.errors.join("; "),
    };
  }

  // Reuse cross-learner cached clip for the same objective + deliveryLevel + locale + scriptHash
  const cached = args.cache.get(args.spec.cacheKey);
  if (cached) {
    return {
      status: "reused_from_cache",
      effectiveMode: "deterministic_plus_generated_clips",
      clip: cached,
      gateReceipt: cached.gateReceipt,
      estimatedCostUsd: 0,
    };
  }

  const estimate = estimateClipGpuCostUsd({
    profileId: args.gpuProfileId,
    clipDurationSec: args.spec.durationSec,
  });
  const budget = args.budgetTracker.tryReserveBudget({
    tenantId: args.tenantId,
    estimatedCostUsd: estimate.estimatedUsdForClip,
    now: args.now,
  });
  if (!budget.allowed) {
    return {
      status: "budget_fallback",
      effectiveMode: "deterministic_video",
      reason: budget.reason,
      estimatedCostUsd: estimate.estimatedUsdForClip,
    };
  }

  const produced = await args.generateClip(args.spec);
  const receipt = await evaluateGeneratedClipGates({
    spec: args.spec,
    frames: produced.frames,
    videoPath: produced.videoPath,
    lessonScriptText: args.lessonScriptText,
    hooks: args.gateHooks,
    now: args.now,
  });
  if (!receipt.passed) {
    return {
      status: "rejected",
      effectiveMode: "deterministic_video",
      gateReceipt: receipt,
      reason: receipt.rejectionReasons.join("; "),
      estimatedCostUsd: estimate.estimatedUsdForClip,
    };
  }

  const approved: ApprovedGeneratedClip = {
    spec: args.spec,
    videoPath: produced.videoPath,
    durationMs: produced.durationMs,
    checksum: produced.checksum,
    gateReceipt: receipt,
    fromCache: false,
  };
  args.cache.put(approved, args.now);
  return {
    status: "approved",
    effectiveMode: "deterministic_plus_generated_clips",
    clip: approved,
    gateReceipt: receipt,
    estimatedCostUsd: estimate.estimatedUsdForClip,
  };
}

// ---------------------------------------------------------------------------
// (e) RunPod GPU cost estimator per clip minute + per-tenant daily budget cap
// ---------------------------------------------------------------------------

export type RunPodVideoGpuProfileId =
  | "runpod-l40s-48gb"
  | "runpod-rtx6000ada-48gb"
  | "runpod-a100-pcie-80gb"
  | "runpod-a100-sxm-80gb"
  | "runpod-h100-sxm-80gb";

export interface RunPodVideoGpuProfile {
  profileId: RunPodVideoGpuProfileId;
  gpuName: string;
  vramGb: number;
  /** Hourly ceiling USD from infra/runpod/deployments/*.json (estimated; not a live billing quote). */
  hourlyCeilingUsd: number;
  /** Estimated GPU seconds needed to synthesize 1 second of 720p video clip (model-dependent baseline). */
  gpuSecondsPerVideoSecond: number;
  /** Startup/queue/overhead multiplier (matches infra/runpod/capacity/cost-worksheet.md). */
  overheadFactor: number;
  /** Honest marker: repository ceilings are estimates until replaced by live RunPod account quotes. */
  rateIsEstimate: true;
}

export const RUNPOD_VIDEO_GPU_PROFILES: Record<RunPodVideoGpuProfileId, RunPodVideoGpuProfile> = {
  "runpod-l40s-48gb": {
    profileId: "runpod-l40s-48gb",
    gpuName: "NVIDIA L40S 48GB",
    vramGb: 48,
    hourlyCeilingUsd: 1.2,
    gpuSecondsPerVideoSecond: 18,
    overheadFactor: 1.15,
    rateIsEstimate: true,
  },
  "runpod-rtx6000ada-48gb": {
    profileId: "runpod-rtx6000ada-48gb",
    gpuName: "NVIDIA RTX 6000 Ada 48GB",
    vramGb: 48,
    hourlyCeilingUsd: 1.2,
    gpuSecondsPerVideoSecond: 16,
    overheadFactor: 1.15,
    rateIsEstimate: true,
  },
  "runpod-a100-pcie-80gb": {
    profileId: "runpod-a100-pcie-80gb",
    gpuName: "NVIDIA A100 PCIe 80GB",
    vramGb: 80,
    hourlyCeilingUsd: 2.5,
    gpuSecondsPerVideoSecond: 12,
    overheadFactor: 1.15,
    rateIsEstimate: true,
  },
  "runpod-a100-sxm-80gb": {
    profileId: "runpod-a100-sxm-80gb",
    gpuName: "NVIDIA A100 SXM 80GB",
    vramGb: 80,
    hourlyCeilingUsd: 2.5,
    gpuSecondsPerVideoSecond: 10,
    overheadFactor: 1.15,
    rateIsEstimate: true,
  },
  "runpod-h100-sxm-80gb": {
    profileId: "runpod-h100-sxm-80gb",
    gpuName: "NVIDIA H100 SXM 80GB",
    vramGb: 80,
    hourlyCeilingUsd: 3.9,
    gpuSecondsPerVideoSecond: 6,
    overheadFactor: 1.15,
    rateIsEstimate: true,
  },
};

export interface ClipGpuCostEstimate {
  profileId: RunPodVideoGpuProfileId;
  hourlyCeilingUsd: number;
  gpuSecondsPerClipMinute: number;
  estimatedUsdPerClipMinute: number;
  clipDurationSec: number;
  estimatedUsdForClip: number;
  rateIsEstimate: true;
}

/**
 * Estimate GPU cost per minute of generated video clip (and for a specific
 * clip duration) on a RunPod pool profile.
 */
export function estimateClipGpuCostUsd(args: {
  profileId: RunPodVideoGpuProfileId;
  clipDurationSec?: number;
  gpuSecondsPerVideoSecondOverride?: number;
}): ClipGpuCostEstimate {
  const profile = RUNPOD_VIDEO_GPU_PROFILES[args.profileId];
  const secPerSec = args.gpuSecondsPerVideoSecondOverride ?? profile.gpuSecondsPerVideoSecond;
  const clipDurationSec = args.clipDurationSec ?? 60;
  const gpuSecondsPerClipMinute = 60 * secPerSec * profile.overheadFactor;
  const estimatedUsdPerClipMinute = Number(((gpuSecondsPerClipMinute / 3600) * profile.hourlyCeilingUsd).toFixed(4));
  const estimatedUsdForClip = Number(((estimatedUsdPerClipMinute * clipDurationSec) / 60).toFixed(4));
  return {
    profileId: profile.profileId,
    hourlyCeilingUsd: profile.hourlyCeilingUsd,
    gpuSecondsPerClipMinute: Math.round(gpuSecondsPerClipMinute),
    estimatedUsdPerClipMinute,
    clipDurationSec,
    estimatedUsdForClip,
    rateIsEstimate: true,
  };
}

export interface TenantBudgetReservation {
  allowed: boolean;
  tenantId: string;
  day: string;
  spentUsd: number;
  dailyCapUsd: number;
  remainingUsd: number;
  fallbackMode: ExplainerMode;
  reason?: "clip_budget_exceeded";
}

/**
 * Per-tenant daily USD cap for generated video clips. When a tenant reaches
 * its daily cap, clip generation is denied and the pipeline falls back to
 * `deterministic_video` (slideshow-only).
 */
export class TenantVideoBudgetTracker {
  private readonly defaultDailyCapUsd: number;
  private readonly tenantCaps = new Map<string, number>();
  private readonly spendByTenantDay = new Map<string, number>();

  constructor(opts: { defaultDailyCapUsd?: number; tenantCaps?: Record<string, number> } = {}) {
    this.defaultDailyCapUsd = Math.max(0, opts.defaultDailyCapUsd ?? 5.0);
    if (opts.tenantCaps) {
      for (const [tenantId, cap] of Object.entries(opts.tenantCaps)) {
        this.tenantCaps.set(tenantId, Math.max(0, cap));
      }
    }
  }

  private key(tenantId: string, day: string): string {
    return `${tenantId}::${day}`;
  }

  getDailyCapUsd(tenantId: string): number {
    return this.tenantCaps.get(tenantId) ?? this.defaultDailyCapUsd;
  }

  getSpentUsd(tenantId: string, now = new Date()): number {
    const day = now.toISOString().slice(0, 10);
    return this.spendByTenantDay.get(this.key(tenantId, day)) ?? 0;
  }

  tryReserveBudget(args: { tenantId: string; estimatedCostUsd: number; now?: Date }): TenantBudgetReservation {
    const day = (args.now ?? new Date()).toISOString().slice(0, 10);
    const k = this.key(args.tenantId, day);
    const cap = this.getDailyCapUsd(args.tenantId);
    const current = this.spendByTenantDay.get(k) ?? 0;
    const cost = Math.max(0, args.estimatedCostUsd);

    if (current + cost > cap + 1e-9) {
      return {
        allowed: false,
        tenantId: args.tenantId,
        day,
        spentUsd: Number(current.toFixed(4)),
        dailyCapUsd: cap,
        remainingUsd: Number(Math.max(0, cap - current).toFixed(4)),
        fallbackMode: "deterministic_video",
        reason: "clip_budget_exceeded",
      };
    }

    const next = Number((current + cost).toFixed(4));
    this.spendByTenantDay.set(k, next);
    return {
      allowed: true,
      tenantId: args.tenantId,
      day,
      spentUsd: next,
      dailyCapUsd: cap,
      remainingUsd: Number(Math.max(0, cap - next).toFixed(4)),
      fallbackMode: "deterministic_plus_generated_clips",
    };
  }
}

// ---------------------------------------------------------------------------
// (f) deterministic_plus_generated_clips scene clip insertion
// ---------------------------------------------------------------------------

export interface ComposedSceneSegment {
  sceneId: string;
  kind: "slideshow_frame" | "generated_clip";
  durationMs: number;
  slideshowFramePath: string;
  clipId?: string;
  clipVideoPath?: string;
  gateReceiptChecksum?: string;
  /**
   * CX10: on every `generated_clip` segment, the clip's flash check result.
   * Only a clip with `passed: true` is ever inserted; a client that receives
   * this composition plays a generated clip only when it reads `true` here.
   */
  photosensitivity?: { passed: true; method: string; methodVersion: number };
  droppedReason?: string;
}

export interface ClipCompositionPlan {
  requestedMode: "deterministic_video" | "deterministic_plus_generated_clips";
  effectiveMode: "deterministic_video" | "deterministic_plus_generated_clips";
  segments: ComposedSceneSegment[];
  insertedClipIds: string[];
  rejectedClipIds: Array<{ clipId: string; reason: string }>;
}

/** Verify a clip carries a complete, passed gate + WS9 vision review receipt. */
export function isClipEligibleForSceneInsertion(clip: ApprovedGeneratedClip): { eligible: boolean; reason?: string } {
  const specCheck = validateGeneratedClipSpec(clip.spec);
  if (!specCheck.valid) return { eligible: false, reason: `invalid_spec:${specCheck.errors[0]}` };
  if (!clip.gateReceipt?.passed) return { eligible: false, reason: "gate_receipt_not_passed" };
  if (clip.gateReceipt.visionReviewerVerdict !== "approved") return { eligible: false, reason: "ws9_vision_review_not_approved" };
  if (clip.gateReceipt.checks.length < 5 || !clip.gateReceipt.checks.every((c) => c.passed)) {
    return { eligible: false, reason: "incomplete_gate_checks" };
  }
  // CX10: no clip is served without a passed flash check, including a cached
  // clip whose receipt predates the check.
  if (clip.gateReceipt.photosensitivity?.passed !== true) return { eligible: false, reason: "photosensitivity_not_passed" };
  if (!clip.videoPath?.trim()) return { eligible: false, reason: "missing_video_path" };
  if (clip.spec.containsPersonalData !== false) return { eligible: false, reason: "personal_data_not_cleared" };
  return { eligible: true };
}

/**
 * Compose the deterministic slideshow spine with gate-verified generated clips
 * for matching scenes (`deterministic_plus_generated_clips`).
 *
 * Invariants:
 *   - Slideshow stays the spine: every scene has a deterministic PNG fallback.
 *   - Only clips whose gate receipt AND WS9 vision review verdict are approved
 *     are inserted; unverified clips are rejected and dropped to slideshow frames.
 *   - If budget fallback is active or zero clips are eligible, `effectiveMode`
 *     honestly reports `"deterministic_video"`.
 */
export function composeSlideshowWithApprovedClips(args: {
  scenes: Array<{ scene: ExplainerScene; durationMs: number; slideshowFramePath: string }>;
  approvedClips?: ApprovedGeneratedClip[];
  requestedMode?: "deterministic_video" | "deterministic_plus_generated_clips";
  budgetFallbackToSlideshowOnly?: boolean;
}): ClipCompositionPlan {
  const requestedMode = args.requestedMode ?? "deterministic_plus_generated_clips";
  const rejectedClipIds: Array<{ clipId: string; reason: string }> = [];
  const eligibleByScene = new Map<string, ApprovedGeneratedClip>();

  if (requestedMode === "deterministic_plus_generated_clips" && !args.budgetFallbackToSlideshowOnly) {
    for (const clip of args.approvedClips ?? []) {
      const check = isClipEligibleForSceneInsertion(clip);
      if (!check.eligible) {
        rejectedClipIds.push({ clipId: clip.spec?.clipId ?? "unknown", reason: check.reason ?? "unverified" });
        continue;
      }
      if (!eligibleByScene.has(clip.spec.sceneId)) {
        eligibleByScene.set(clip.spec.sceneId, clip);
      }
    }
  } else if (args.budgetFallbackToSlideshowOnly) {
    for (const clip of args.approvedClips ?? []) {
      rejectedClipIds.push({ clipId: clip.spec?.clipId ?? "unknown", reason: "clip_budget_exceeded" });
    }
  }

  const insertedClipIds: string[] = [];
  const segments: ComposedSceneSegment[] = args.scenes.map(({ scene, durationMs, slideshowFramePath }) => {
    const clip = eligibleByScene.get(scene.id);
    if (!clip) {
      return {
        sceneId: scene.id,
        kind: "slideshow_frame",
        durationMs,
        slideshowFramePath,
      };
    }
    insertedClipIds.push(clip.spec.clipId);
    const receiptDigest = `sha256:${createHash("sha256").update(JSON.stringify(clip.gateReceipt)).digest("hex")}`;
    return {
      sceneId: scene.id,
      kind: "generated_clip",
      durationMs,
      slideshowFramePath,
      clipId: clip.spec.clipId,
      clipVideoPath: clip.videoPath,
      gateReceiptChecksum: receiptDigest,
      photosensitivity: {
        passed: true,
        method: clip.gateReceipt.photosensitivity!.method,
        methodVersion: clip.gateReceipt.photosensitivity!.methodVersion,
      },
    };
  });

  return {
    requestedMode,
    effectiveMode: insertedClipIds.length > 0 ? "deterministic_plus_generated_clips" : "deterministic_video",
    segments,
    insertedClipIds,
    rejectedClipIds,
  };
}
