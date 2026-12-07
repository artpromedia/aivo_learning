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

/**
 * Where an activity sits in the pack's instructional sequence. A publishable
 * pack is a complete teaching arc, not a question bank: it must open with
 * direct instruction, move through guided and independent practice with
 * formative checks, provide reteaching for learners who miss the checks,
 * ask for transfer to a new context, and close with summative evidence.
 * `validateAuthoredPackFloor` enforces minimum coverage per phase
 * (see `PHASE_MINIMUMS` in validate-floor.ts).
 */
export type InstructionalPhase =
  | "instruction"
  | "guided_practice"
  | "independent_practice"
  | "formative_check"
  | "reteach"
  | "transfer"
  | "summative";

/** How a learner produces a response at a given functioning level. */
export type ResponseMode =
  | "verbal"
  | "single_word"
  | "text"
  | "selection"
  | "pointing"
  | "aac_symbol"
  | "eye_gaze"
  | "switch_scan"
  | "gesture"
  | "manipulation"
  | "drawing";

/** One achievement level within a rubric criterion. */
export interface RubricLevel {
  /** Numeric score for this level; unique within the criterion. */
  score: number;
  /** Short label, e.g. "Emerging" / "Developing" / "Secure". */
  label: string;
  /** Observable evidence descriptor for this level — what the scorer sees. */
  descriptor: string;
}

/** One scoring dimension of a rubric. */
export interface RubricCriterion {
  /** Stable id, unique within the rubric. */
  id: string;
  /** What this criterion measures, teacher-facing. */
  description: string;
  /** Ordered achievement levels; the floor requires at least three. */
  levels: RubricLevel[];
}

/**
 * Scoring rubric for constructed-response evidence. REQUIRED by the publish
 * floor on every `summative` activity and on every free-form (`freeForm:
 * true`) or `draw` activity — anything a simple answer key cannot score.
 */
export interface Rubric {
  criteria: RubricCriterion[];
}

/**
 * The authored variant of an activity for one functioning level: how the
 * prompt is re-presented and how the learner responds. The publish floor
 * requires a variant for every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC level
 * an activity declares, and rejects verbal response modes on NON_VERBAL /
 * PRE_SYMBOLIC variants.
 */
export interface LevelVariant {
  /** Re-authored learner-facing prompt for this level. */
  prompt: string;
  /** Primary response modality the learner uses at this level. */
  responseMode: ResponseMode;
  /**
   * Optional full set of equivalent response modalities accepted by this
   * variant (e.g. selection, pointing, aac_symbol, eye_gaze, switch_scan).
   * When present, planners and sufficiency checks honor every listed mode.
   */
  responseModes?: ResponseMode[];
  /** Concrete supports, e.g. "modeled example", "AAC core board overlay". */
  supports: string[];
  /**
   * What THIS variant elicits, when it differs from the base activity (a
   * connector-only answer to a sentence-combining task, a single word for a
   * sentence). The validator requires it whenever a variant narrows a
   * sentence-production demand: the access mode is fine, the changed
   * demand must be represented.
   */
  evidenceClaim?: EvidenceClaim;

  // ---- LevelVariant v2 (special-needs fix, Phase 0). Every field below is
  // optional, so packs authored before v2 stay valid. A variant that sets
  // none of them still means what it meant before: the base activity with a
  // different prompt and response mode. tutor-runtime applies these fields
  // in CC6; until then they are carried and ignored. ----

  /**
   * The activity type this variant renders as, when it differs from the
   * base activity (a `tap` on two photos in place of a typed `voice` turn).
   * Absent: the base activity's type.
   */
  type?: ActivityType;
  /**
   * This variant's OWN choices. When present they replace the base
   * activity's choices, so a NON_VERBAL or PRE_SYMBOLIC variant is not the
   * grade-level choice list with a sentence added. The `correct` flag is
   * authored per variant and is never inferred from position.
   */
  choices?: Array<{ id: string; label: string; correct?: boolean; value?: string }>;
  /**
   * Symbol, photo or object-cue references for this variant. Ids must
   * resolve to entries in `pack.assets`, like `Activity.assetRefs`.
   */
  assetRefs?: string[];
  /**
   * This variant's own stimulus, when the base passage is not what this
   * learner works from. Absent: the base activity's stimulus. The
   * stimulus-preservation rule still holds: a variant may replace a
   * stimulus, it may not silently drop evidence the item needs.
   */
  stimulus?: string;
  /**
   * How a response to this variant is scored. Absent: `accuracy`.
   *   accuracy       the learner's own response is right or wrong
   *   prompt_level   the evidence is how much prompting the response needed
   *                  (a TrialRecord prompt level), not a right/wrong mark
   *   observational  an adult records what they saw; never an accuracy figure
   */
  scoring?: VariantScoring;
  /**
   * Who wrote this variant. Optional on old data; read it through
   * `variantAuthorship`, which treats an undeclared NON_VERBAL or
   * PRE_SYMBOLIC variant as `template`. A template variant never counts
   * toward a level claim (CC6 enforces this in the floor).
   */
  authoredBy?: VariantAuthorship;
  /**
   * Required with `authoredBy: "agent_checked"`: which agent run wrote the
   * variant, which separate agent run reviewed it, when, and the batch it
   * shipped in (for the after-release sample audit). Agent and job names
   * only; never a person's name or contact.
   */
  agentReview?: AgentReview;
}

/** The record an `agent_checked` variant carries (D4 as amended 2026-12-06). */
export interface AgentReview {
  /** The agent run that wrote the variant (agent, model or job id). */
  writer: string;
  /** The separate agent run that reviewed it; never the writer. */
  reviewer: string;
  /** ISO 8601 date-time of the review. */
  reviewedAt: string;
  /** The batch the variant shipped in; the sample audit works per batch. */
  batch: string;
}

/** How a response to a variant is scored (LevelVariant v2). */
export const VARIANT_SCORING_MODES = ["accuracy", "observational", "prompt_level"] as const;
export type VariantScoring = (typeof VARIANT_SCORING_MODES)[number];

/**
 * Who wrote a variant (LevelVariant v2).
 *   human               written by a person for this level
 *   generated_reviewed  produced by a generator and reviewed by a person
 *   agent_checked       written by an agent for this level, passed the
 *                       floor's level checks and a review by a separate
 *                       agent (`agentReview`); no person reviewed it
 *                       (D4 as amended 2026-12-06)
 *   template            produced by a generator from the STANDARD activity,
 *                       not reviewed for this level
 * The value says how the text was made and checked. It never says a
 * specialist approved it.
 */
export const VARIANT_AUTHORSHIPS = ["human", "generated_reviewed", "agent_checked", "template"] as const;
export type VariantAuthorship = (typeof VARIANT_AUTHORSHIPS)[number];

/** Levels at which an undeclared `authoredBy` is read as `template`. */
export const TEMPLATE_BY_DEFAULT_LEVELS = ["NON_VERBAL", "PRE_SYMBOLIC"] as const;

/**
 * The authorship a variant is treated as having. A declared value is
 * returned as written. An undeclared value is `template` at NON_VERBAL and
 * PRE_SYMBOLIC (the levels where a generated variant was shown to be the
 * STANDARD activity with a sentence added), and `null` (not declared) at
 * every other level.
 */
export function variantAuthorship(
  level: string,
  variant: Pick<LevelVariant, "authoredBy"> | null | undefined,
): VariantAuthorship | null {
  if (variant?.authoredBy) return variant.authoredBy;
  return (TEMPLATE_BY_DEFAULT_LEVELS as readonly string[]).includes(level) ? "template" : null;
}

/** The scoring mode a variant is treated as having: absent means `accuracy`. */
export function variantScoring(
  variant: Pick<LevelVariant, "scoring"> | null | undefined,
): VariantScoring {
  return variant?.scoring ?? "accuracy";
}

/**
 * Sensitive content topics an adult can exclude for one learner (D16).
 * Mirrors `CONTENT_TOPICS` in `@aivo/aivo-intelligence-contracts`
 * (learner-support). This package does not depend on the contracts, so the
 * list is declared here and twin-tested in `@aivo/lesson-shell`, which
 * depends on both.
 */
export const CONTENT_TOPICS = [
  "food_and_eating",
  "body_and_weight",
  "death_and_grief",
  "suicide_and_self_harm",
  "abuse_and_personal_safety",
  "family_structure",
  "romance",
  "violence",
] as const;
export type ContentTopic = (typeof CONTENT_TOPICS)[number];

/**
 * task-support@v1 task demand vocabulary (mirrors @aivo/lesson-shell
 * TASK_DEMANDS minus `access_support`; twin-tested there). What an activity
 * actually ELICITS — the evidence it can support is bound to this, never
 * to its phase label alone.
 */
export const EVIDENCE_DEMANDS = [
  "recognition",
  "reconstruction",
  "cued_formulation",
  "independent_generation",
  "transfer",
  "unscored_expression",
] as const;
export type EvidenceDemand = (typeof EVIDENCE_DEMANDS)[number];

export interface EvidenceClaim {
  demand: EvidenceDemand;
  /** Teacher-facing note: what this activity can and cannot show. */
  note: string;
}

/**
 * Pack-level statement of how the pack as a whole serves one functioning
 * level. The publish floor requires an authored entry for ALL five levels —
 * absence of adaptation metadata never implies support.
 */
export interface PackLevelAdaptation {
  /** How this pack adapts for learners at this level, teacher-facing. */
  description: string;
  /** Concrete supports available at this level (at least two). */
  supports: string[];
  /** Response modalities available at this level (at least one). */
  responseModes: ResponseMode[];
}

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
  /**
   * Functioning levels this activity is *designed* for. The publish floor
   * requires an EXPLICIT per-activity declaration — an activity with no
   * declared levels serves no one (absence of metadata never implies
   * universal support). Optional in the type only so drafts can iterate.
   */
  functioningLevels?: Array<
    "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC"
  >;
  /**
   * Authored per-level variants. REQUIRED by the publish floor for every
   * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC level the activity declares.
   */
  variants?: Partial<
    Record<
      "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC",
      LevelVariant
    >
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
   * Optional full passage, source note, scenario, or data table preserved
   * across all functioning-level variants so accessible variants simplify
   * directions/response demands without dropping required reading or evidence.
   */
  stimulus?: string;
  /**
   * Choices for `multiple_choice`/`tap`/`match`. The `correct` flag marks
   * the correct answer(s). For `drag_drop`, `value` is the label/zone id.
   */
  choices?: Array<{ id: string; label: string; correct?: boolean; value?: string }>;
  /** For `voice`: expected answer; "|" separates alternative variants. */
  expectedAnswer?: string;
  /**
   * Machine-readable phoneme sequence for oral-blending / phoneme-manipulation
   * activities (e.g. `["/b/", "/u/", "/s/"]`), keeping TTS/accessibility
   * metadata structured instead of scraping `/.../` out of learner prose.
   */
  targetPhonemes?: string[];
  /**
   * Marks an explicitly NON-assessed, free-form practice activity (e.g.
   * open-ended "explain your thinking" voice turns). Assessed `voice`
   * activities must carry a non-empty `expectedAnswer`; `freeForm: true`
   * is the only escape hatch the validator accepts.
   */
  freeForm?: boolean;
  /**
   * When `true`, `choices` / cards have a meaningful fixed order (e.g. a
   * sequence or ordered set) and runtimes must preserve authored order
   * rather than shuffling them per session.
   */
  fixedOrder?: boolean;
  /** Asset references; ids must resolve to entries in `pack.assets`. */
  assetRefs?: string[];
  difficulty: DifficultyLevel;
  /**
   * Instructional-sequence phase. Optional in the type so drafts can
   * iterate; REQUIRED on every activity by the publish floor, which also
   * enforces minimum per-phase coverage and sequence ordering.
   */
  phase?: InstructionalPhase;
  /**
   * Scoring rubric. REQUIRED by the publish floor on `summative`
   * activities and on free-form / `draw` activities.
   */
  rubric?: Rubric;
  /** Optional explicit adaptation profile. */
  adaptations?: AdaptationProfile;
  /** Free-form tags for content-router experiments / cohort selection. */
  tags?: string[];
  /**
   * Sensitive topics this activity touches (D16). An activity whose topics
   * include one a learner's adults have excluded is withheld for that
   * learner. Absent or empty: no sensitive topic. Unlike `tags`, this is a
   * closed vocabulary and a policy input.
   */
  topics?: ContentTopic[];
  /**
   * How a response to this activity is scored (LevelVariant v2 modes).
   * Absent: `accuracy`. Speech, SEL, executive-function and life-skills
   * activities whose answers have no right/wrong key use `observational` or
   * `prompt_level`, so no accuracy figure is produced for them. When an
   * authored level variant is served, tutor-runtime sets this from the
   * variant's `scoring` (falling back to the activity's own).
   */
  scoring?: VariantScoring;
  /**
   * task-support@v1: the demand this activity actually elicits. REQUIRED by
   * the validator when an independent-phase activity supplies its own
   * answer (an ordered sentence or an accepted answer printed in the
   * prompt): such an activity practises reconstruction or recognition and
   * cannot certify independent generation.
   */
  evidenceClaim?: EvidenceClaim;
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
   * activity overrides it. NOTE: `defaultAdaptations.functioningLevels`
   * no longer feeds level coverage — the publish floor requires every
   * activity to declare its levels explicitly. */
  defaultAdaptations?: AdaptationProfile;
  /**
   * Pack-level adaptation statement for each functioning level. The publish
   * floor requires authored entries for ALL FIVE levels (STANDARD,
   * SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC) — absence of
   * adaptation metadata never implies support. Optional in the type only so
   * drafts can iterate.
   */
  levelAdaptations?: Partial<
    Record<
      "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC",
      PackLevelAdaptation
    >
  >;
  /**
   * Low-communication levels this pack deliberately does NOT claim for any of
   * its skills, each with the construct reason (for example: decoding print
   * needs letters to stand for sounds, so no pre-symbolic performance
   * evidences it). The publish floor then does not require activity coverage
   * at that level — instead of authored filler — but still requires the
   * pack-level `levelAdaptations` entry, which states what a learner at that
   * level is offered. Only LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC may be
   * unclaimed, and no scored activity of the pack may declare an unclaimed
   * level; unscored instruction or reteach routines may (participation).
   */
  unclaimedLevels?: Partial<Record<"LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC", string>>;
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
  | "unclaimed_level_invalid"
  | "unclaimed_level_scored"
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
  | "answer_revealing_choice_label"
  | "variant_omits_stimulus"
  | "voice_expected_answer_empty"
  // task-support@v1 evidence-claim rules (validateContentPack)
  | "answer_supplied_in_prompt"
  | "claim_exceeds_elicited_demand"
  | "variant_changes_demand_unclaimed"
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
  | "missing_functioning_level"
  // Production-authoring floor rules (validateAuthoredPackFloor)
  | "invalid_reviewer_identity"
  | "invalid_publisher_identity"
  | "not_yet_published"
  | "future_review_timestamp"
  | "missing_instructional_phase"
  | "insufficient_phase_coverage"
  | "invalid_sequence_order"
  | "missing_rubric"
  | "invalid_rubric"
  | "missing_level_declaration"
  | "insufficient_level_coverage"
  | "missing_level_adaptation"
  | "missing_level_variant"
  | "incompatible_response_mode"
  | "insufficient_assets"
  | "insufficient_visual_support"
  | "insufficient_modalities"
  | "unreviewed_skill"
  | "unknown_standard"
  // CX11 (content-lint.ts): no eye-contact demand; no masking scored as
  // correct; listening is not tied to a still or folded body.
  | "eye_contact_demand"
  | "masking_scored_correct"
  | "listening_posture_demand";

export interface ContentPackIssue {
  code: ContentPackIssueCode;
  /** Activity / asset id the issue applies to, if any. */
  refId?: string;
  detail: string;
}
