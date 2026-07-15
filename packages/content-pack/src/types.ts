/**
 * Content-pack schema (§5 Content infrastructure, v2.1 §9.3 Build).
 *
 * A "content pack" is a sealed, versioned bundle of authored learning
 * activities for a specific (subject, gradeBand) slice — e.g. the
 * "K-Math-Fall-2026" pack. Packs are produced by the admin CMS
 * (services/admin-svc `content-cms` routes: draft → review → publish) and
 * consumed by tutor-runtime as bootstrap scaffolding for `planSession()`
 * and as seed material for live LLM generation.
 *
 * AIVO's runtime principle is *generate live, don't pre-author* — packs
 * are not the primary source of activities at session time. They cover
 * cold-start, offline, and budget-capped degraded states, and give the
 * generator high-quality exemplars to imitate.
 *
 * Note: the `FALLBACK_ACTIVITIES` constant in
 * apps/web/src/components/discovery/useDiscoveryEngine.ts is a separate,
 * intentionally minimal client-side safety net for the no-token /
 * ai-svc-unreachable case. It is *not* superseded by this package.
 *
 * Each `Activity` references a `Skill` from `@aivo/skill-graphs` so the
 * pack can be checked for coverage gaps before publish.
 */
import type { GradeBand, Subject } from "@aivo/skill-graphs";
export type { GradeBand, Subject } from "@aivo/skill-graphs";

/** An asset the activity needs at runtime. */
export interface Asset {
  /** Stable id; e.g. "img-apple-01". */
  id: string;
  /**
   * Asset kind. `image`/`audio`/`video` are CDN-hosted blobs; `inline_svg`
   * stores the SVG markup directly inside the pack (used for tiny shapes).
   */
  kind: "image" | "audio" | "video" | "inline_svg" | "captions";
  /** CDN URL for blob assets, or the inline SVG markup for `inline_svg`. */
  src: string;
  /**
   * Required for image/video assets — alt text shown to screen readers and
   * displayed if the asset fails to load. Required for accessibility (WCAG
   * 1.1.1) but optional in the type so we can validate at the validator
   * layer with a clearer error message.
   */
  alt?: string;
  /** Approximate runtime length, ms, for audio/video. */
  durationMs?: number;
  /**
   * SHA-256 hex of the asset bytes. Optional on drafts, REQUIRED by the
   * publish floor for every asset. For `inline_svg` the bytes are the
   * `src` string itself (UTF-8) and the floor verifies the hash inline;
   * for CDN blobs use `verifyAssetChecksums` with a byte resolver.
   */
  checksum?: string;
  /** Caption track language (required when kind === "captions"). */
  lang?: string;
  /** Optional learner-visible label for captions track selectors. */
  label?: string;
  /** Default caption track. */
  default?: boolean;
}

/** Activity types map to stage-runtime renderers. Keep in sync with
 * `BeatType` in `@aivo/stage-ui`. */
export type ActivityType =
  | "narration"
  | "multiple_choice"
  | "drag_drop"
  | "voice"
  | "draw"
  | "tap"
  | "match"
  | "video"
  | "audio";

export type DifficultyLevel = "intro" | "core" | "stretch";

/** Adaptations the runtime should apply when rendering this activity. */
export interface AdaptationProfile {
  /** Maximum number of distractors to show on screen at once. */
  maxOnScreenChoices?: number;
  /** Force-on subtitles regardless of the learner's sensory profile. */
  forceSubtitles?: boolean;
  /** Reduce/disable motion (vestibular hypersensitivity). */
  reducedMotion?: boolean;
  /** Additional time allowed (ms) before a "still thinking?" prompt. */
  extraThinkingTimeMs?: number;
  /** Functioning levels this activity is *designed* for. If unset, the
   * activity is considered universal. */
  functioningLevels?: Array<
    "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC"
  >;
}

/** A single learning activity. */
export interface Activity {
  /** Stable id, unique within the pack. */
  id: string;
  /** Display title. */
  title: string;
  /** The skill (from `@aivo/skill-graphs`) this activity assesses /
   * teaches. Use the `Skill.id`. */
  skillId: string;
  type: ActivityType;
  /** Learner-facing prompt or narration. */
  prompt: string;
  /**
   * Choices for `multiple_choice`/`tap`/`match`. The `correct` flag marks
   * the correct answer(s). For `drag_drop`, `value` is the label/zone id.
   */
  choices?: Array<{ id: string; label: string; correct?: boolean; value?: string }>;
  /** For `voice`: expected answer; "|" separates alternative variants. */
  expectedAnswer?: string;
  /**
   * Marks an explicitly NON-assessed, free-form practice activity (e.g.
   * open-ended "explain your thinking" voice turns). Assessed `voice`
   * activities must carry a non-empty `expectedAnswer`; `freeForm: true`
   * is the only escape hatch the validator accepts.
   */
  freeForm?: boolean;
  /** Asset references; ids must resolve to entries in `pack.assets`. */
  assetRefs?: string[];
  difficulty: DifficultyLevel;
  /** Optional explicit adaptation profile. */
  adaptations?: AdaptationProfile;
  /** Free-form tags for content-router experiments / cohort selection. */
  tags?: string[];
}

/**
 * Human review attestation — REQUIRED before a pack may be published.
 *
 * The review block is optional on drafts (authors iterate before review)
 * but `validateAuthoredPackFloor` — the publishable floor enforced by the
 * admin-svc publish route and by tutor-svc's starter/seed gates — rejects
 * any pack without a complete, digest-matching review. `contentDigest`
 * binds the review to the exact content that was reviewed: it is the
 * SHA-256 of the canonical pack JSON excluding this block (see
 * `computeContentDigest`), so editing the pack after review invalidates
 * the attestation until it is re-reviewed.
 */
export interface PackReview {
  /** Stable reviewer identifier (SSO subject / email). */
  reviewerId: string;
  /** Human-readable reviewer name. */
  reviewerName: string;
  /** ISO-8601 timestamp of the review. */
  reviewedAt: string;
  /** Pack version the review applies to — must equal `pack.version`. */
  packVersion: string;
  /** Standards the reviewer verified alignment against (framework codes
   * or graph ids). Must be non-empty. */
  standards: string[];
  /** What changed in this version, learner/teacher-facing. Non-empty. */
  releaseNotes: string;
  /** SHA-256 hex of the canonical pack content excluding `review`. */
  contentDigest: string;
}

/**
 * A bundled, versioned content pack. Integrity is provided by the
 * review chain (`review.contentDigest` over the canonical content plus
 * per-asset SHA-256 checksums) enforced at publish time by
 * `validateAuthoredPackFloor`.
 */
export interface ContentPack {
  /** Stable id, e.g. "k-math-fall-2026". */
  id: string;
  /** Display title. */
  title: string;
  /** Pack version, semver. Bump on any change to authored content. */
  version: string;
  /** Schema version this pack targets — bump when this file's types
   * change in a backward-incompatible way. */
  schemaVersion: 1;
  subject: Subject;
  gradeBand: GradeBand;
  /** Skill-graph ids whose skills this pack provides activities for. */
  skillGraphRefs: string[];
  /** Author / publisher metadata. */
  publisher: { name: string; email?: string };
  /** Public-domain or license string ("CC-BY-4.0", "Proprietary", ...). */
  license: string;
  /** ISO-8601 publish timestamp. */
  publishedAt: string;
  assets: Asset[];
  activities: Activity[];
  /** Default adaptation profile applied to every activity unless the
   * activity overrides it. */
  defaultAdaptations?: AdaptationProfile;
  /**
   * Review attestation. Optional while the pack is a draft; REQUIRED (and
   * digest-verified) by the publish floor — see `PackReview`.
   */
  review?: PackReview;
}

/** Issue codes surfaced by the validators (`validateContentPack` and the
 * publish floor `validateAuthoredPackFloor`). */
export type ContentPackIssueCode =
  | "missing_required_field"
  | "duplicate_activity_id"
  | "duplicate_asset_id"
  | "unknown_asset_ref"
  | "missing_asset_alt"
  | "no_correct_choice"
  | "multiple_correct_in_single_choice"
  | "voice_missing_expected"
  | "missing_captions_asset"
  | "empty_pack"
  | "unsupported_schema_version"
  // Structural rules that apply to every lifecycle stage (validateContentPack)
  | "invalid_version"
  | "duplicate_activity_prompt"
  | "template_distractors"
  | "voice_expected_answer_empty"
  // Publish-floor rules (validateAuthoredPackFloor)
  | "missing_review"
  | "incomplete_review"
  | "review_version_mismatch"
  | "review_digest_mismatch"
  | "unknown_skill_graph_ref"
  | "graph_subject_mismatch"
  | "graph_grade_band_mismatch"
  | "unknown_skill_id"
  | "missing_asset_checksum"
  | "invalid_asset_checksum"
  | "asset_checksum_mismatch"
  | "asset_checksum_unverifiable"
  | "missing_functioning_level";

export interface ContentPackIssue {
  code: ContentPackIssueCode;
  /** Activity / asset id the issue applies to, if any. */
  refId?: string;
  detail: string;
}
