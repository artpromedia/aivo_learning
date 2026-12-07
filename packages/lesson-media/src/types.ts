/**
 * @aivo/lesson-media — the platform-neutral contract for the Personalized
 * Lesson Explainer (ADR 0017; design handoff `design_handoff_lesson_explainer`).
 *
 * This package is a LEAF: it depends only on zod. It never imports React,
 * React Native, Node-only modules, client storage or any provider SDK, so
 * web, native and every service consume one contract. The lesson runtime
 * (`@aivo/lesson-shell`) re-exports these types on its prepare response.
 *
 * Every payload here is learner-safe by construction: no learner identity,
 * no diagnoses, no IEP language, no raw brain state — accommodation state
 * travels only as the allowlisted boolean/enum render flags of
 * `ExplainerProfile`, and `assertLearnerSafeScript` audits every
 * learner-visible string at composition time.
 */

export const EXPLAINER_SCHEMA_VERSION = "lesson-explainer/1" as const;
export type ExplainerSchemaVersion = typeof EXPLAINER_SCHEMA_VERSION;

/** Version pin of the deterministic composer — part of every cache key. */
export const EXPLAINER_COMPOSER_VERSION = "explainer-composer/1" as const;

// ---------------------------------------------------------------------------
// Status vocabularies (design §14)
// ---------------------------------------------------------------------------

/**
 * Server pipeline status. v1 (storyboard-only) uses `disabled_by_policy`,
 * `ready`, `stale`, `retired`, `failed_final` and `unavailable`; the
 * generation-pipeline states exist so the encoded-video phases attach
 * without a contract change. Clients must render every value honestly.
 */
export const EXPLAINER_STATUSES = [
  "disabled_by_policy",
  "not_requested",
  "queued",
  "storyboarding",
  "narrating",
  "rendering",
  "quality_check",
  "ready",
  "stale",
  "retired",
  "failed_retryable",
  "failed_final",
  "unavailable",
] as const;
export type ExplainerStatus = (typeof EXPLAINER_STATUSES)[number];

/** Cross-device playback ledger state, owned by the server. */
export const EXPLAINER_PLAYBACK_STATES = [
  "not_started",
  "in_progress",
  "completed",
  "skipped",
] as const;
export type ExplainerPlaybackState = (typeof EXPLAINER_PLAYBACK_STATES)[number];

/** Typed failure reasons — never learner-facing copy. */
export const EXPLAINER_FAILURE_REASONS = [
  "compose_failed",
  "duration_out_of_policy",
  "forbidden_vocabulary",
  "missing_accessibility_description",
  "schema_invalid",
  "kill_switch",
  "mode_off",
  "asset_retired",
  "asset_stale",
] as const;
export type ExplainerFailureReason = (typeof EXPLAINER_FAILURE_REASONS)[number];

// ---------------------------------------------------------------------------
// Scene vocabulary (design §17)
// ---------------------------------------------------------------------------

/**
 * Closed scene-kind enum. `optional_generated_clip` is contract-reserved:
 * such scenes are nonessential by rule (they drop silently when absent and
 * narration must stand alone) and no generative provider exists in v1.
 */
export const EXPLAINER_SCENE_KINDS = [
  "tutor_intro",
  "objective",
  "prior_knowledge",
  "concept",
  "worked_example",
  "compare_contrast",
  "misconception",
  "encouragement",
  "vocabulary",
  "diagram",
  "number_line",
  "fraction_bars",
  "array",
  "sentence",
  "timeline",
  "map",
  "code_trace",
  "static_illustration",
  "optional_generated_clip",
  "recap",
  "lesson_transition",
] as const;
export type ExplainerSceneKind = (typeof EXPLAINER_SCENE_KINDS)[number];

/** Motion budget per scene (design §21). Reduced motion renders all as none. */
export const EXPLAINER_MOTION_LEVELS = ["none", "gentle", "standard"] as const;
export type ExplainerMotionLevel = (typeof EXPLAINER_MOTION_LEVELS)[number];

// ---------------------------------------------------------------------------
// Renditions (phase 3+; absent in v1 — storyboard is the baseline)
// ---------------------------------------------------------------------------

export const EXPLAINER_RENDITION_KINDS = [
  "mp4",
  "low_data_mp4",
  "hls",
  "audio",
  "poster",
  // Profile Visibility & Recap pack: captions + transcript are first-class
  // renditions of the encoded media, timed to its ACTUAL narration audio.
  "captions",
  "transcript",
] as const;
export type ExplainerRenditionKind = (typeof EXPLAINER_RENDITION_KINDS)[number];

/**
 * An encoded rendition reference. `endpoint` is always an authenticated,
 * session-scoped API path — never a raw storage reference or public URL.
 */
export interface ExplainerRendition {
  kind: ExplainerRenditionKind;
  endpoint: string;
  bytes?: number;
  width?: number;
  height?: number;
  /** sha256:<hex> integrity checksum of the artifact. */
  checksum?: string;
  /** Opaque rendition id (the endpoint's last segment). */
  renditionId?: string;
  contentType?: string;
  /** Measured duration of the ENCODED media (playback-timeline truth). */
  durationMs?: number;
  /** Language of the narration/captions actually encoded. */
  language?: string;
  /** Whether this rendition includes generated video. Older descriptors may omit this. */
  containsGeneratedClips?: boolean;
}

/**
 * Encoded-media render state for a descriptor (Profile Visibility & Recap
 * pack). `media[]` is present ONLY with status `ready`; every other state
 * leaves the storyboard/transcript path fully usable. Never a percentage.
 */
export const EXPLAINER_RENDER_STATES = [
  "not_requested",
  "queued",
  "running",
  "quality_check",
  "ready",
  "failed",
  "cancelled",
  "retired",
  "unavailable",
] as const;
export type ExplainerRenderState = (typeof EXPLAINER_RENDER_STATES)[number];

export interface ExplainerRenderInfo {
  status: ExplainerRenderState;
  /** Typed reason for failed/unavailable/cancelled (ops data, not learner copy). */
  reasonCode?: string;
  /** True when a later poll may change the state (queued/running/quality_check). */
  pending: boolean;
  /** Narration voice is synthetic (computer-generated), never a live person. */
  narration: "synthetic_voice" | null;
}

// ---------------------------------------------------------------------------
// Events (design §27) — engagement-only, never learning evidence
// ---------------------------------------------------------------------------

export const EXPLAINER_EVENT_TYPES = [
  "explainer_shown",
  "explainer_played",
  "explainer_paused",
  "explainer_completed",
  "explainer_skipped",
  "explainer_replayed",
  "explainer_caption_toggled",
  "explainer_transcript_opened",
  "explainer_speed_changed",
  "explainer_audio_only_selected",
  "explainer_fallback_used",
  "explainer_issue_reported",
] as const;
export type ExplainerEventType = (typeof EXPLAINER_EVENT_TYPES)[number];

/** The six fixed report categories (design §20) — no free text in v1. */
export const EXPLAINER_REPORT_CATEGORIES = [
  "confusing",
  "captions_wrong",
  "sound_broken",
  "visual_incorrect",
  "did_not_match",
  "something_else",
] as const;
export type ExplainerReportCategory = (typeof EXPLAINER_REPORT_CATEGORIES)[number];

/** Playback surfaces, for privacy-safe metrics labels. */
export const EXPLAINER_SURFACES = ["web", "phone", "tablet", "pad"] as const;
export type ExplainerSurface = (typeof EXPLAINER_SURFACES)[number];

/** Fallback ladder rungs (design §15/§18) — every rung truthful and evented. */
export const EXPLAINER_FALLBACK_KINDS = [
  "storyboard",
  "audio_only",
  "transcript",
  "key_ideas",
  "start_lesson",
] as const;
export type ExplainerFallbackKind = (typeof EXPLAINER_FALLBACK_KINDS)[number];

export const EXPLAINER_FALLBACK_CAUSES = [
  "offline",
  "failed",
  "policy",
  "bandwidth",
  "tts_unavailable",
  "learner_choice",
] as const;
export type ExplainerFallbackCause = (typeof EXPLAINER_FALLBACK_CAUSES)[number];

/**
 * Operational fallback reason stamped on a descriptor when encoded video
 * cannot be served (e.g. worker timeout, dead-lettered render job, or daily
 * clip budget cap). Never rendered verbatim as learner copy.
 */
export const EXPLAINER_FALLBACK_REASONS = [
  "render_timeout",
  "render_dead_lettered",
  "render_failed",
  "queue_saturated",
  "clip_budget_exceeded",
  "clip_gate_rejected",
  "tts_unavailable",
] as const;
export type ExplainerFallbackReason = (typeof EXPLAINER_FALLBACK_REASONS)[number];

/** Effective client playback mode for an explainer descriptor. */
export const EXPLAINER_PLAYBACK_MODES = [
  "encoded_video",
  "storyboard_client_tts",
  "audio_only",
  "transcript_only",
] as const;
export type ExplainerPlaybackMode = (typeof EXPLAINER_PLAYBACK_MODES)[number];

// ---------------------------------------------------------------------------
// Generated scene-clip contract (WS7 / Decision D4)
// ---------------------------------------------------------------------------

/** Short clip bounds: 5–10 s illustrating a single scene (never free-form). */
export const GENERATED_CLIP_MIN_DURATION_SEC = 5 as const;
export const GENERATED_CLIP_MAX_DURATION_SEC = 10 as const;

/**
 * Cross-learner reusable cache identity for a generated scene clip.
 * Strictly keyed by objective, delivery level, locale, script hash, and model
 * slug — never learner identity or personal data.
 */
export interface GeneratedClipCacheKey {
  objectiveCode: string;
  deliveryLevel: string;
  locale: string;
  scriptHash: string;
  modelSlug: string;
}

/**
 * Contract for an optional generated video clip inserted into a single
 * explainer scene. Always derived from the lesson script (never free-form)
 * and provably free of learner personal data so reserve clips cache across
 * learners at the same objective and delivery level.
 */
export interface GeneratedClipSpec {
  clipId: string;
  sceneId: string;
  objectiveCode: string;
  deliveryLevel: string;
  locale: string;
  /** Clamped 5–10 s duration illustrating one lesson scene. */
  durationSec: number;
  /** Prompt strictly compiled from the lesson script (never free-form user input). */
  scriptDerivedPrompt: string;
  /** Lesson fact/scene references grounding this prompt. */
  sourceSceneFactRefs: string[];
  /** Structural invariant: clips must never contain personal data. */
  containsPersonalData: false;
  cacheKey: GeneratedClipCacheKey;
  /** Candidate open-weight model slug (e.g. "wan-video", "hunyuan-video", "ltx-video"). */
  modelSlug: string;
}

export const GENERATED_CLIP_GATE_CHECKS = [
  "frame_safety_classification",
  "no_realistic_people_or_children_faces",
  "on_screen_text_script_match",
  "ws9_vision_review_agent",
  "photosensitivity_flash_check",
] as const;
export type GeneratedClipGateCheckName = (typeof GENERATED_CLIP_GATE_CHECKS)[number];

/**
 * CX10 (HM1): the result of the WCAG 2.3.1 flash check run on every decoded
 * frame of a generated clip (`checkClipPhotosensitivity` in
 * @aivo/lesson-media-render). A clip without `passed: true` here is never
 * inserted into a scene; the slideshow frame is served instead.
 */
export interface GeneratedClipPhotosensitivity {
  passed: boolean;
  /** The analysis method and its version, so a receipt says what it checked. */
  method: string;
  methodVersion: number;
  analyzedFrameCount: number;
  /** Present when the method reports it; the per-pixel file check does not. */
  frameRateHz?: number;
  /** Most general flashes found in any one-second period within one 10-degree field (frame check only). */
  maxGeneralFlashesPerSecond?: number;
  /** Most red flashes found in any one-second period within one 10-degree field (frame check only). */
  maxRedFlashesPerSecond?: number;
  /** Why it failed: general_flash, red_flash, or incomplete or unusable frames. Empty when passed. */
  failures: string[];
}

export interface GeneratedClipGateCheckResult {
  check: GeneratedClipGateCheckName;
  passed: boolean;
  detail: string;
  score?: number;
}

/**
 * Auditable automated gate receipt required before any generated clip may
 * enter a learner-facing scene (D6: automated multi-gate + WS9 vision review
 * agent, fail-closed, no per-clip human review).
 */
export interface GeneratedClipGateReceipt {
  clipId: string;
  cacheKey: GeneratedClipCacheKey;
  passed: boolean;
  checkedAt: string;
  sampledFrameCount: number;
  checks: GeneratedClipGateCheckResult[];
  safetyClassifierVersion: string;
  visionReviewerModelId: string;
  visionReviewerVerdict: "approved" | "rejected" | "error";
  /**
   * CX10: the flash check. Optional only so receipts stored before it existed
   * still parse; such a clip is not eligible for a scene until it is re-checked.
   */
  photosensitivity?: GeneratedClipPhotosensitivity;
  rejectionReasons: string[];
}

/** A clip that has cleared every gate and carries its receipt for scene insertion. */
export interface ApprovedGeneratedClip {
  spec: GeneratedClipSpec;
  videoPath: string;
  durationMs: number;
  /** sha256:<hex> integrity checksum of the rendered clip file. */
  checksum: string;
  gateReceipt: GeneratedClipGateReceipt;
  fromCache: boolean;
}

// ---------------------------------------------------------------------------
// Generation strategy (ADR 0017 Decision 5)
// ---------------------------------------------------------------------------

/**
 * `profile_cell` (default): one asset per (lesson content hash × safe
 * profile fingerprint × locale × tutor) — cross-learner shareable, zero
 * learner identity. `session_unique` is pilot-only, flag-gated, and NOT
 * implemented in v1; it still may never place learner identity in media.
 */
export const EXPLAINER_GENERATION_STRATEGIES = ["profile_cell", "session_unique"] as const;
export type ExplainerGenerationStrategy = (typeof EXPLAINER_GENERATION_STRATEGIES)[number];

// ---------------------------------------------------------------------------
// Explainer modes + kill switch (ADR 0017 Decision 7)
// ---------------------------------------------------------------------------

export const EXPLAINER_MODES = [
  "off",
  "storyboard_only",
  "deterministic_video",
  "deterministic_plus_generated_clips",
] as const;
export type ExplainerMode = (typeof EXPLAINER_MODES)[number];

/** Modes the lesson service and render worker can currently serve. */
export const IMPLEMENTED_EXPLAINER_MODES: readonly ExplainerMode[] = [
  "off",
  "storyboard_only",
  "deterministic_video",
  "deterministic_plus_generated_clips",
];

// ---------------------------------------------------------------------------
// Descriptor
// ---------------------------------------------------------------------------

export interface TranscriptBlock {
  sceneId: string;
  /** Learner-facing scene label ("Worked example"). */
  label: string;
  startMs: number;
  /** Narration text of the scene (cues joined). */
  text: string;
  /** Visual description (the scene's accessibilityDescription). */
  description: string;
}

/**
 * The prepare-response payload. Absent = feature off or disabled_by_policy
 * (the ready stage renders byte-identical to a build without the feature).
 * The server owns every field; clients never mutate a descriptor.
 */
export type ExplainerOfferFallbackReason =
  | "overview_not_applicable"
  | "overview_unavailable"
  | "overview_render_pending"
  | "overview_render_unavailable"
  | "pacing_support"
  | "presentation_preference";

export type ExplainerUnavailableReason = "language_unsupported";

export interface LessonExplainerDescriptor {
  schemaVersion: ExplainerSchemaVersion;
  /** Opaque asset id — never enumerable, never a storage reference. */
  explainerId: string;
  status: ExplainerStatus;
  /** Provenance join back to the served lesson template. */
  lessonTemplateId: string;
  lessonVersion: number;
  /** sha256:<hex> of the served lesson content — freshness binding. */
  contentHash: string;
  /** Honest duration from the composed timeline (never a target claim). */
  durationSec: number;
  /** The storyboard (phase 1+). Present iff status is ready/stale. */
  script?: ExplainerScriptShape;
  /** Encoded renditions — present only when `render.status` is `ready`. */
  media?: ExplainerRendition[];
  /** Encoded-media render state; absent when the video mode is off. */
  render?: ExplainerRenderInfo;
  transcript?: TranscriptBlock[];
  /** ≤3 learner-safe key ideas — same list the completion state shows. */
  keyIdeas?: string[];
  posterKind: "diagram" | "tutor";
  /** Safe profile fingerprint (cache identity) — provably PII-free. */
  profileHash: string;
  /** Skipping is a neutral, first-class path — structurally always true. */
  canSkip: true;
  /** Server-owned cross-device playback ledger. */
  playback: {
    state: ExplainerPlaybackState;
    progressMs: number | null;
    completedAt: string | null;
    skippedAt: string | null;
  };
  source: "deterministic" | "generated";
  generatedAt?: string;
  /** Present on failed_retryable only. */
  retryable?: boolean;
  /** Typed reason — for logs/ops; never rendered to learners. */
  reasonCode?: ExplainerFailureReason;
  /** Typed fallback reason when render timed out, dead-lettered, or capped. */
  fallbackReason?: ExplainerFallbackReason;
  /** Effective playback mode (e.g. storyboard_client_tts after render timeout). */
  playbackMode?: ExplainerPlaybackMode;
  staleReason?: "lesson_updated" | "profile_updated";
  /** The existing descriptor is the short preview. The full overview is additive. */
  overview?: ExpandedExplainerDescriptor;
  firstOffer?: "overview" | "preview";
  firstOfferReason?: ExplainerOfferFallbackReason;
  presentationPace?: "standard" | "slower";
}

/**
 * Structural shape of the storyboard script. The authoritative runtime
 * validation lives in `schema.ts` (`explainerScriptSchema`); this interface
 * exists so the descriptor type carries no zod dependency for consumers
 * that only read.
 */
export interface ExplainerScriptShape {
  schemaVersion: ExplainerSchemaVersion;
  composerVersion: string;
  lessonTemplateId: string;
  lessonVersion: number;
  lessonContentHash: string;
  lessonTitle: string;
  objective: string;
  skillCode: string;
  tutorSlug: string;
  tutorName: string;
  tutorEmoji: string;
  locale: string;
  narrationPace?: "early_reader";
  targetDurationMs: number;
  totalDurationMs: number;
  scenes: ExplainerSceneShape[];
  keyIdeas: string[];
  vocabulary: string[];
  transcript: TranscriptBlock[];
}

export interface ExplainerCueShape {
  /** Offset from scene start. */
  atMs: number;
  /** Time the cue stays on screen (also its caption duration), ≥ 1200ms. */
  durationMs: number;
  /** Narration + caption text — one clause, learner-safe. */
  text: string;
}

export interface ExplainerSceneShape {
  id: string;
  kind: ExplainerSceneKind;
  /** Learner-facing scene label for the seek bar / transcript. */
  label: string;
  durationMs: number;
  cues: ExplainerCueShape[];
  /** Key words rendered on-scene (never essential alone). */
  onScreenText: string[];
  visual?: ExplainerVisualShape;
  motionLevel: ExplainerMotionLevel;
  /**
   * REQUIRED visual description (design §19 adText). Composition fails
   * without it — the described-narration variant and the transcript reader
   * are built from this field.
   */
  accessibilityDescription: string;
  /** Which validated lesson fields this scene compiled from (audit trail). */
  lessonFactRefs: string[];
  /** How the scene renders under reduced motion (default: static). */
  reducedMotionOverride?: "static";
  /**
   * `worked_example` scenes only (C03): the id of the lesson step whose
   * KEYED answer this scene narrates ("The answer: …"). The runtime reads it
   * to classify the learner's later attempt on that same step as guided
   * practice rather than fresh independent mastery. Absent on code-trace
   * worked examples (they narrate a run line, not a key) and on scripts
   * stored before the field existed (the runtime then falls back to the
   * `steps[i]` audit ref).
   */
  narratedStepId?: string;
}

/** Typed deterministic visual specs — text/math never left to pixels. */
export type ExplainerVisualShape =
  | { type: "tutor"; emoji: string }
  | { type: "goalCard"; text: string }
  | { type: "chips"; items: string[] }
  | {
      type: "bars";
      bars: Array<{ den: number; fill: number; label: string }>;
    }
  | { type: "sentence"; words: string[]; hot?: number[] }
  | { type: "scene"; emoji: string; caption: string }
  | { type: "compare"; left: string; right: string; verdict: string }
  | { type: "codeTrace"; blocks: string[]; runLine?: string }
  | { type: "keyIdeas"; items: string[] };

// ---------------------------------------------------------------------------
// Safe personalization profile (design §5)
// ---------------------------------------------------------------------------

export const EXPLAINER_PACINGS = ["slow", "moderate", "fast"] as const;
export type ExplainerPacing = (typeof EXPLAINER_PACINGS)[number];

/**
 * The ONLY personalization surface the explainer pipeline may read. Derived
 * server-side from the learner-safe RenderProfile + approved preferences;
 * the raw TutorAdaptationProfile (mastery maps, needs, accommodations)
 * never crosses this boundary. Contains no learner identity by type AND by
 * the strict schema in `schema.ts` (unknown keys rejected).
 */
export interface ExplainerProfile {
  readAloudAuto: boolean;
  chunking: boolean;
  reducedChoices: boolean;
  largeText: boolean;
  visualsFirst: boolean;
  simplifiedCopy: boolean;
  confidenceGoal: boolean;
  extraWaitTime: boolean;
  pacing: ExplainerPacing;
  reducedMotion: boolean;
  highContrast: boolean;
  /** Captions are on by default for everyone; this locks them on. */
  captionsPreferred: boolean;
  audioDescriptionPreferred: boolean;
  aacMode: boolean;
  locale: string;
  tutorSlug: string;
  /** Approved-list theme only — never inferred. Absent = neutral example. */
  interestTheme?: string;
}

/** Personalization classes for review sampling + ops labels (design §5). */
export const EXPLAINER_PROFILE_CLASSES = ["P0", "P1", "P2", "P3"] as const;
export type ExplainerProfileClass = (typeof EXPLAINER_PROFILE_CLASSES)[number];

// ---------------------------------------------------------------------------
// Locales the composer can produce content for (chrome localizes separately;
// when the learner locale is unsupported the offer states the content
// language honestly — design §26).
// ---------------------------------------------------------------------------

export const SUPPORTED_EXPLAINER_LOCALES = ["en"] as const;

// ---------------------------------------------------------------------------
// Expanded / recap / targeted-reteach explanations (Profile Visibility &
// Recap pack). Optional and on demand — never a gate before practice.
// ---------------------------------------------------------------------------

export interface ExpandedExplainerDescriptor {
  schemaVersion: "lesson-explainer-expanded/1";
  /** expanded (preview/recap, 180–300 s) | targeted (reteach). */
  format: "expanded" | "targeted";
  purpose: "preview" | "recap" | "reteach";
  /** ready | not_applicable (honest: too little reviewed content, never padded) | unavailable. */
  status: "ready" | "not_applicable" | "unavailable";
  /** POST the expanded request before playing a preview that contains keyed examples. */
  requiresRequest?: true;
  reasonCode?: string;
  /** Present when ready. Opaque asset id (events reference it). */
  explainerId?: string;
  lessonTemplateId: string;
  lessonVersion: number;
  contentHash: string;
  durationSec?: number;
  /** Learner-controlled chapters (title + start). */
  sections?: Array<{ id: string; kind: string; title: string; startMs: number; durationMs: number }>;
  /** The storyboard (validated `lesson-explainer-expanded/1` script). */
  script?: unknown;
  transcript?: TranscriptBlock[];
  keyIdeas?: string[];
  /** Language the narration/captions/transcript are actually in. */
  language?: string;
  /** Review status of the extension content used, when any (adult/operator data). */
  extensionReview?: "reviewed" | "draft_pending_review" | "verified_generated" | null;
  /** Keyed lesson items this explanation narrates: guided practice from now on. */
  narratedStepIds?: string[];
  media?: ExplainerRendition[];
  render?: ExplainerRenderInfo;
  /** Typed fallback reason when render timed out, dead-lettered, or failed. */
  fallbackReason?: ExplainerFallbackReason;
  /** Effective playback mode (e.g. storyboard_client_tts after render timeout). */
  playbackMode?: ExplainerPlaybackMode;
  playback?: {
    state: ExplainerPlaybackState;
    progressMs: number | null;
    completedAt: string | null;
    skippedAt: string | null;
  };
  canSkip: true;
}
