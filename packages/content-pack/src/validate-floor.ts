/**
 * The authored-pack PUBLISH FLOOR.
 *
 * `validateContentPack` (validate.ts) is the structural bar every pack must
 * clear at every lifecycle stage. This module adds the *publishable* bar —
 * what it takes for a pack to be served to learners as real authored
 * content:
 *
 *   - a complete review attestation whose `contentDigest` matches
 *     `computeContentDigest(pack)` and whose `packVersion` matches
 *     `pack.version` (the review → digest chain is the pack integrity
 *     mechanism);
 *   - every `activity.skillId` resolves to a skill in the pack's declared
 *     skill graphs (`skillGraphRefs` → `@aivo/skill-graphs`), and each
 *     referenced graph's subject / grade band matches the pack's;
 *   - a SHA-256 checksum for every asset (verified inline for
 *     `inline_svg`; `verifyAssetChecksums` covers fetched blobs);
 *   - full functioning-level coverage: at least one activity must serve
 *     each of the five levels (STANDARD, SUPPORTED, LOW_VERBAL,
 *     NON_VERBAL, PRE_SYMBOLIC — the `@aivo/level-transforms` ladder).

 *   - no learner-facing text that demands eye contact, and no masking
 *     behaviour scored as the correct answer (CX11, `content-lint.ts`).
 *
 * admin-svc's content-cms publish route enforces this floor server-side;
 * tutor-svc enforces it on starter packs at boot; and the seed registry
 * computes `isRealAuthoredPack` from it.
 */
import { getSeedGraph, indexGraph } from "@aivo/skill-graphs";
import type { GradeBand, Skill, SkillGraph } from "@aivo/skill-graphs";
import type {
  Activity,
  Asset,
  ContentPack,
  ContentPackIssue,
  InstructionalPhase,
  PackReview,
  ResponseMode,
  Rubric,
} from "./types.js";
import { variantAuthorship, variantScoring } from "./types.js";
import type { AgentReview } from "./types.js";
import { validateContentPack } from "./validate.js";
import { computeContentDigest, sha256Hex, SHA256_HEX_RE } from "./digest.js";
import { neurodiversityLintIssues } from "./content-lint.js";

/**
 * The five functioning levels of the platform's access ladder (kept in
 * sync with `FunctioningLevel` in `@aivo/level-transforms` and the
 * `AdaptationProfile.functioningLevels` union in types.ts). A publishable
 * pack must cover ALL five.
 */
export const FUNCTIONING_LEVELS = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
] as const;

export type FunctioningLevelName = (typeof FUNCTIONING_LEVELS)[number];

export interface AuthoredPackFloorOptions {
  /**
   * Resolve a `skillGraphRefs` entry to a graph. Defaults to the static
   * `@aivo/skill-graphs` seed registry (`getSeedGraph`); the CMS can inject
   * its own resolver for tenant-hosted graphs.
   */
  resolveGraph?: (ref: string) => SkillGraph | undefined;
  /**
   * "Now" for publish-date enforcement (ms since epoch or Date). Defaults
   * to the real clock. A pack whose `publishedAt` is in the future is NOT
   * publishable/servable — scheduling belongs to the CMS workflow, never to
   * a pre-dated pack.
   */
  now?: number | Date;
}

/**
 * Minimum activities per instructional phase for a publishable pack — a
 * pack must be a complete teaching arc, not a question bank. Sum = 19, so
 * the floor also implies a minimum pack size.
 */
export const PHASE_MINIMUMS: Readonly<Record<InstructionalPhase, number>> = Object.freeze({
  instruction: 2,
  guided_practice: 3,
  independent_practice: 4,
  formative_check: 3,
  reteach: 2,
  transfer: 2,
  summative: 3,
});

export const INSTRUCTIONAL_PHASES = Object.keys(PHASE_MINIMUMS) as InstructionalPhase[];

/** Minimum authored assets in a publishable pack. */
export const MIN_ASSETS = 4;

/** Minimum activities that must reference at least one asset (visual /
 * audio modality support beyond plain text). */
export const MIN_ACTIVITIES_WITH_ASSETS = 6;

/** Minimum distinct activity types (modalities) in a publishable pack. */
export const MIN_DISTINCT_MODALITIES = 4;

/** Minimum activities serving EACH functioning level. */
export const MIN_ACTIVITIES_PER_LEVEL = 3;

/** Response modes a learner can use without speech. */
export const NON_VERBAL_RESPONSE_MODES: readonly ResponseMode[] = Object.freeze([
  "selection",
  "pointing",
  "aac_symbol",
  "eye_gaze",
  "switch_scan",
  "gesture",
  "manipulation",
  "drawing",
]);

/**
 * Reserved / non-production identity domains. A publishable pack must carry
 * a real production publisher and reviewer identity — `.local`, example,
 * test and localhost identities are authoring placeholders and never clear
 * the floor.
 */
const RESERVED_IDENTITY_DOMAIN_RE =
  /(^|[.@])(localhost|local|test|invalid|example|example\.(com|org|net))$/i;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function identityDomainOf(email: string): string {
  const at = email.lastIndexOf("@");
  return at === -1 ? email : email.slice(at + 1);
}

/** True iff the identity is an email on a real (non-reserved) domain. */
export function isProductionIdentity(email: string): boolean {
  return EMAIL_RE.test(email) && !RESERVED_IDENTITY_DOMAIN_RE.test(identityDomainOf(email));
}

function nonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

// ─────────────────────── grade-band compatibility ──────────────────────

const GRADE_BAND_ORDER: readonly GradeBand[] = [
  "PRE_K",
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "ADULT",
];

/**
 * Standard US band groups. A graph's declared coverage (its own gradeBand
 * plus its skills' gradeBands) is widened to the boundaries of the groups
 * it touches — curriculum slices are authored per band (early childhood /
 * primary PK-2, elementary 3-5, middle 6-8, high 9-12), so e.g. the
 * `csta-coding-k2` graph (skills introduced at K) legitimately anchors a
 * grade-2 pack, while a K pack referencing a 9-12 graph still fails.
 */
const GRADE_BAND_GROUPS: readonly (readonly GradeBand[])[] = [
  ["PRE_K", "K", "1", "2"],
  ["3", "4", "5"],
  ["6", "7", "8"],
  ["9", "10", "11", "12"],
  ["ADULT"],
];

function bandIndex(band: GradeBand): number {
  return GRADE_BAND_ORDER.indexOf(band);
}

function groupBounds(band: GradeBand): { lo: number; hi: number } {
  for (const group of GRADE_BAND_GROUPS) {
    if (group.includes(band)) {
      return { lo: bandIndex(group[0]), hi: bandIndex(group[group.length - 1]) };
    }
  }
  const i = bandIndex(band);
  return { lo: i, hi: i };
}

/** True iff `packBand` falls within the graph's group-widened grade span. */
export function graphCoversGradeBand(graph: SkillGraph, packBand: GradeBand): boolean {
  const bands = new Set<GradeBand>([graph.gradeBand]);
  for (const skill of graph.skills) bands.add(skill.gradeBand);
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (const band of bands) {
    const { lo: gLo, hi: gHi } = groupBounds(band);
    if (gLo < lo) lo = gLo;
    if (gHi > hi) hi = gHi;
  }
  const i = bandIndex(packBand);
  return i >= lo && i <= hi;
}

// ───────────────────────────── review block ────────────────────────────

function checkIdentities(pack: ContentPack, issues: ContentPackIssue[]): void {
  const review = pack.review;
  if (review && nonEmpty(review.reviewerId) && !isProductionIdentity(review.reviewerId.trim())) {
    issues.push({
      code: "invalid_reviewer_identity",
      refId: pack.id,
      detail: `Pack "${pack.id}" review.reviewerId "${review.reviewerId}" is not a production identity; reviewer ids must be real emails on a production domain (reserved domains like .local / example.* / .test are authoring placeholders).`,
    });
  }
  if (!nonEmpty(pack.publisher?.email)) {
    issues.push({
      code: "invalid_publisher_identity",
      refId: pack.id,
      detail: `Pack "${pack.id}" publisher.email is missing; a publishable pack needs a real production publisher contact.`,
    });
  } else if (!isProductionIdentity(pack.publisher.email!.trim())) {
    issues.push({
      code: "invalid_publisher_identity",
      refId: pack.id,
      detail: `Pack "${pack.id}" publisher.email "${pack.publisher.email}" is not a production identity; reserved domains (.local / example.* / .test / localhost) never clear the publish floor.`,
    });
  }
}

function checkPublishDates(pack: ContentPack, nowMs: number, issues: ContentPackIssue[]): void {
  const publishedAt = Date.parse(pack.publishedAt ?? "");
  if (!Number.isNaN(publishedAt) && publishedAt > nowMs) {
    issues.push({
      code: "not_yet_published",
      refId: pack.id,
      detail: `Pack "${pack.id}" publishedAt ${pack.publishedAt} is in the future; future-dated packs are not publishable or servable (use the CMS scheduling workflow instead of pre-dating content).`,
    });
  }
  const reviewedAt = Date.parse(pack.review?.reviewedAt ?? "");
  if (!Number.isNaN(reviewedAt) && reviewedAt > nowMs) {
    issues.push({
      code: "future_review_timestamp",
      refId: pack.id,
      detail: `Pack "${pack.id}" review.reviewedAt ${pack.review?.reviewedAt} is in the future; a review attestation cannot postdate the clock.`,
    });
  }
}

function checkReview(pack: ContentPack, issues: ContentPackIssue[]): void {
  const review = pack.review;
  if (!review) {
    issues.push({
      code: "missing_review",
      detail: `Pack "${pack.id}" has no review block; a completed human review is required to publish.`,
    });
    return;
  }

  const incomplete = (field: keyof PackReview, why: string): void => {
    issues.push({
      code: "incomplete_review",
      detail: `Pack "${pack.id}" review.${String(field)} ${why}.`,
    });
  };

  if (!nonEmpty(review.reviewerId)) incomplete("reviewerId", "is missing");
  if (!nonEmpty(review.reviewerName)) incomplete("reviewerName", "is missing");
  if (!nonEmpty(review.reviewedAt) || Number.isNaN(Date.parse(review.reviewedAt))) {
    incomplete("reviewedAt", "must be an ISO-8601 timestamp");
  }
  if (
    !Array.isArray(review.standards) ||
    review.standards.length === 0 ||
    !review.standards.every((s) => nonEmpty(s))
  ) {
    incomplete("standards", "must be a non-empty list of standards identifiers");
  }
  if (!nonEmpty(review.releaseNotes)) incomplete("releaseNotes", "is missing");

  if (!nonEmpty(review.packVersion)) {
    incomplete("packVersion", "is missing");
  } else if (review.packVersion !== pack.version) {
    issues.push({
      code: "review_version_mismatch",
      detail: `Pack "${pack.id}" review.packVersion "${review.packVersion}" does not match pack.version "${pack.version}"; the new version must be re-reviewed.`,
    });
  }

  if (!nonEmpty(review.contentDigest) || !SHA256_HEX_RE.test(review.contentDigest)) {
    incomplete("contentDigest", "must be a 64-char lowercase SHA-256 hex digest");
  } else if (review.contentDigest !== computeContentDigest(pack)) {
    issues.push({
      code: "review_digest_mismatch",
      refId: pack.id,
      detail: `Pack "${pack.id}" content changed since it was reviewed (review.contentDigest does not match the canonical content digest); re-review required.`,
    });
  }
}

// ────────────────────────── skill-graph checks ─────────────────────────

function checkSkillGraphs(
  pack: ContentPack,
  resolveGraph: (ref: string) => SkillGraph | undefined,
  issues: ContentPackIssue[],
): Map<string, Skill> {
  const skillsById = new Map<string, Skill>();
  if (!Array.isArray(pack.skillGraphRefs) || pack.skillGraphRefs.length === 0) {
    issues.push({
      code: "missing_required_field",
      detail: `Pack "${pack.id}" declares no skillGraphRefs; a publishable pack must anchor to at least one skill graph.`,
    });
    return skillsById;
  }

  for (const ref of pack.skillGraphRefs) {
    const graph = resolveGraph(ref);
    if (!graph) {
      issues.push({
        code: "unknown_skill_graph_ref",
        refId: ref,
        detail: `Pack "${pack.id}" references unknown skill graph "${ref}".`,
      });
      continue;
    }
    if (graph.subject !== pack.subject) {
      issues.push({
        code: "graph_subject_mismatch",
        refId: ref,
        detail: `Pack "${pack.id}" (subject "${pack.subject}") references graph "${ref}" whose subject is "${graph.subject}".`,
      });
    }
    if (!graphCoversGradeBand(graph, pack.gradeBand)) {
      issues.push({
        code: "graph_grade_band_mismatch",
        refId: ref,
        detail: `Pack "${pack.id}" (gradeBand "${pack.gradeBand}") references graph "${ref}" which does not cover that grade band.`,
      });
    }
    for (const [id, skill] of indexGraph(graph)) skillsById.set(id, skill);
  }

  if (skillsById.size === 0) return skillsById; // every ref was unknown — already reported

  for (const activity of pack.activities ?? []) {
    if (!nonEmpty(activity.skillId)) continue; // reported by validateContentPack
    if (!skillsById.has(activity.skillId)) {
      issues.push({
        code: "unknown_skill_id",
        refId: activity.id,
        detail: `Activity "${activity.id}" references skill "${activity.skillId}" which is not in any declared skill graph (${pack.skillGraphRefs.join(", ")}).`,
      });
    }
  }
  return skillsById;
}

// ─────────────────────── standards ↔ skills alignment ──────────────────

/**
 * Every entry in `review.standards` must resolve to a skill in the pack's
 * declared graphs — either a skill id or one of a skill's frameworkRef
 * codes — and every skill an activity teaches must be covered by the
 * reviewed standards list. This makes the standards attestation a real
 * claim about the content instead of free text.
 */
function checkStandardsAlignment(
  pack: ContentPack,
  skillsById: Map<string, Skill>,
  issues: ContentPackIssue[],
): void {
  const standards = pack.review?.standards;
  if (!Array.isArray(standards) || standards.length === 0 || skillsById.size === 0) return;

  const knownCodes = new Set<string>();
  for (const [id, skill] of skillsById) {
    knownCodes.add(id);
    for (const ref of skill.frameworkRefs ?? []) {
      if (nonEmpty(ref.code)) knownCodes.add(ref.code);
    }
  }

  const reviewed = new Set<string>();
  for (const standard of standards) {
    if (!nonEmpty(standard)) continue; // reported by checkReview
    if (!knownCodes.has(standard)) {
      issues.push({
        code: "unknown_standard",
        refId: pack.id,
        detail: `Pack "${pack.id}" review.standards entry "${standard}" does not resolve to any skill id or framework code in the declared skill graphs (${pack.skillGraphRefs.join(", ")}).`,
      });
      continue;
    }
    reviewed.add(standard);
  }

  for (const activity of pack.activities ?? []) {
    const skillId = activity.skillId;
    if (!nonEmpty(skillId)) continue;
    const skill = skillsById.get(skillId);
    if (!skill) continue; // unknown_skill_id already reported
    const codes = [skillId, ...(skill.frameworkRefs ?? []).map((r) => r.code)];
    if (!codes.some((code) => reviewed.has(code))) {
      issues.push({
        code: "unreviewed_skill",
        refId: activity.id,
        detail: `Activity "${activity.id}" teaches skill "${skillId}" which is not covered by review.standards; every skill served must be part of the reviewed standards attestation.`,
      });
    }
  }
}

// ──────────────────────────── asset checksums ──────────────────────────

function checkAssetChecksum(pack: ContentPack, asset: Asset, issues: ContentPackIssue[]): void {
  if (!nonEmpty(asset.checksum)) {
    issues.push({
      code: "missing_asset_checksum",
      refId: asset.id,
      detail: `Asset "${asset.id}" has no checksum; every published asset needs a SHA-256 hex checksum.`,
    });
    return;
  }
  if (!SHA256_HEX_RE.test(asset.checksum!)) {
    issues.push({
      code: "invalid_asset_checksum",
      refId: asset.id,
      detail: `Asset "${asset.id}" checksum is not a 64-char lowercase SHA-256 hex digest.`,
    });
    return;
  }
  // Inline assets carry their bytes in `src`, so the floor verifies them
  // synchronously. Remote blobs are verified by `verifyAssetChecksums`.
  if (asset.kind === "inline_svg" && sha256Hex(asset.src) !== asset.checksum) {
    issues.push({
      code: "asset_checksum_mismatch",
      refId: asset.id,
      detail: `Inline asset "${asset.id}" checksum does not match sha256(src); the asset body drifted after review.`,
    });
  }
}

/** Bytes provider for `verifyAssetChecksums`. Return the asset's bytes (or
 * the exact source string for text assets); return null/undefined when the
 * asset cannot be fetched. */
export type AssetByteResolver = (
  asset: Asset,
) => Promise<Uint8Array | string | null | undefined> | Uint8Array | string | null | undefined;

/**
 * Verify every asset checksum against actual bytes. `inline_svg` assets are
 * hashed from their `src` directly; all other kinds are fetched through
 * `resolver`. Returns an issue per missing/mismatching/unverifiable asset.
 */
export async function verifyAssetChecksums(
  pack: ContentPack,
  resolver?: AssetByteResolver,
): Promise<ContentPackIssue[]> {
  const issues: ContentPackIssue[] = [];
  for (const asset of pack.assets ?? []) {
    if (!nonEmpty(asset.checksum)) {
      issues.push({
        code: "missing_asset_checksum",
        refId: asset.id,
        detail: `Asset "${asset.id}" has no checksum; every published asset needs a SHA-256 hex checksum.`,
      });
      continue;
    }
    const bytes = asset.kind === "inline_svg" ? asset.src : await resolver?.(asset);
    if (bytes === null || bytes === undefined) {
      issues.push({
        code: "asset_checksum_unverifiable",
        refId: asset.id,
        detail: `Asset "${asset.id}" (${asset.kind}) bytes could not be fetched to verify its checksum.`,
      });
      continue;
    }
    if (sha256Hex(bytes) !== asset.checksum) {
      issues.push({
        code: "asset_checksum_mismatch",
        refId: asset.id,
        detail: `Asset "${asset.id}" bytes do not match the declared checksum.`,
      });
    }
  }
  return issues;
}

// ───────────────────── functioning-level coverage ──────────────────────

/**
 * Levels an activity serves: its OWN explicit declaration only. Absence of
 * metadata never implies universal support — an activity with no declared
 * levels serves no one, and the floor reports it.
 */
function declaredLevels(activity: Activity): readonly FunctioningLevelName[] {
  return activity.adaptations?.functioningLevels ?? [];
}

function checkAdaptations(pack: ContentPack, issues: ContentPackIssue[]): void {
  const counts = new Map<FunctioningLevelName, number>(
    FUNCTIONING_LEVELS.map((level) => [level, 0]),
  );

  for (const activity of pack.activities ?? []) {
    const levels = declaredLevels(activity);
    if (levels.length === 0) {
      issues.push({
        code: "missing_level_declaration",
        refId: activity.id,
        detail: `Activity "${activity.id}" declares no adaptations.functioningLevels; every published activity must state explicitly which functioning levels it serves (absence never implies universal support).`,
      });
      continue;
    }
    const seen = new Set<FunctioningLevelName>();
    for (const level of levels) {
      if (seen.has(level)) continue;
      seen.add(level);
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }

    // Authored variants for the low-communication levels the activity claims.
    for (const level of ["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const) {
      if (!seen.has(level)) continue;
      const variant = activity.adaptations?.variants?.[level];
      if (
        !variant ||
        !nonEmpty(variant.prompt) ||
        !nonEmpty(variant.responseMode) ||
        !Array.isArray(variant.supports) ||
        variant.supports.length === 0 ||
        !variant.supports.every((s) => nonEmpty(s))
      ) {
        issues.push({
          code: "missing_level_variant",
          refId: activity.id,
          detail: `Activity "${activity.id}" declares functioning level ${level} but has no authored adaptations.variants.${level} (prompt + responseMode + at least one support); claiming a level without authoring its variant is not support.`,
        });
        continue;
      }
      const modesToCheck: ResponseMode[] = [
        variant.responseMode,
        ...(Array.isArray(variant.responseModes) ? variant.responseModes : []),
      ];
      for (const mode of modesToCheck) {
        const nonVerbalOk = NON_VERBAL_RESPONSE_MODES.includes(mode);
        if (level === "LOW_VERBAL") {
          if (!nonVerbalOk && mode !== "single_word") {
            issues.push({
              code: "incompatible_response_mode",
              refId: activity.id,
              detail: `Activity "${activity.id}" LOW_VERBAL variant uses responseMode "${mode}"; low-verbal learners need single_word or a non-verbal response mode (${NON_VERBAL_RESPONSE_MODES.join(", ")}).`,
            });
          }
        } else if (!nonVerbalOk) {
          issues.push({
            code: "incompatible_response_mode",
            refId: activity.id,
            detail: `Activity "${activity.id}" ${level} variant uses responseMode "${mode}"; ${level} learners cannot use speech-dependent response modes — use one of: ${NON_VERBAL_RESPONSE_MODES.join(", ")}.`,
          });
        }
      }
    }
  }

  // A level the pack declares unclaimed (with its construct reason) is
  // exempt from activity coverage; a scored activity may not then claim it.
  const unclaimed = unclaimedLevelsOf(pack, issues);
  for (const activity of pack.activities ?? []) {
    if (UNSCORED_PHASES.has(activity.phase ?? "")) continue;
    for (const level of declaredLevels(activity)) {
      if (!unclaimed.has(level)) continue;
      issues.push({
        code: "unclaimed_level_scored",
        refId: activity.id,
        detail: `Activity "${activity.id}" (${activity.phase}) declares functioning level ${level}, which pack "${pack.id}" declares unclaimed; only unscored instruction or reteach routines may declare an unclaimed level.`,
      });
    }
  }

  for (const level of FUNCTIONING_LEVELS) {
    if (unclaimed.has(level)) continue;
    const count = counts.get(level) ?? 0;
    if (count < 1) {
      issues.push({
        code: "missing_functioning_level",
        detail: `Pack "${pack.id}" has no activity serving functioning level ${level}; a publishable pack needs authored coverage of all five levels.`,
      });
    } else if (count < MIN_ACTIVITIES_PER_LEVEL) {
      issues.push({
        code: "insufficient_level_coverage",
        detail: `Pack "${pack.id}" serves functioning level ${level} with only ${count} activit${count === 1 ? "y" : "ies"}; the publish floor requires at least ${MIN_ACTIVITIES_PER_LEVEL} per level.`,
      });
    }
  }

  // Pack-level adaptation statements — all five, fully authored.
  for (const level of FUNCTIONING_LEVELS) {
    const entry = pack.levelAdaptations?.[level];
    if (
      !entry ||
      !nonEmpty(entry.description) ||
      !Array.isArray(entry.supports) ||
      entry.supports.filter((s) => nonEmpty(s)).length < 2 ||
      !Array.isArray(entry.responseModes) ||
      entry.responseModes.length === 0
    ) {
      issues.push({
        code: "missing_level_adaptation",
        detail: `Pack "${pack.id}" has no complete levelAdaptations entry for ${level} (description + at least two supports + at least one responseMode); every published pack must author its adaptation story for all five functioning levels.`,
      });
    }
  }
}

/** Phases that teach rather than collect evidence. */
const UNSCORED_PHASES: ReadonlySet<string> = new Set(["instruction", "reteach"]);
/** Levels a pack may leave unclaimed; STANDARD and SUPPORTED never. */
const UNCLAIMABLE_LEVELS: ReadonlySet<string> = new Set(["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]);
/** A construct reason short enough to be a label is not a reason. */
export const MIN_UNCLAIMED_REASON_LENGTH = 60;

function unclaimedLevelsOf(pack: ContentPack, issues: ContentPackIssue[]): Set<FunctioningLevelName> {
  const out = new Set<FunctioningLevelName>();
  for (const [level, reason] of Object.entries(pack.unclaimedLevels ?? {})) {
    if (!UNCLAIMABLE_LEVELS.has(level)) {
      issues.push({
        code: "unclaimed_level_invalid",
        detail: `Pack "${pack.id}" declares ${level} unclaimed; only LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC may be left unclaimed.`,
      });
      continue;
    }
    if (typeof reason !== "string" || reason.trim().length < MIN_UNCLAIMED_REASON_LENGTH) {
      issues.push({
        code: "unclaimed_level_invalid",
        detail: `Pack "${pack.id}" declares ${level} unclaimed without a construct reason of at least ${MIN_UNCLAIMED_REASON_LENGTH} characters saying why no performance at that level evidences its skills.`,
      });
      continue;
    }
    out.add(level as FunctioningLevelName);
  }
  return out;
}

// ─────────────── level-claim checks (CC6, measure mode) ───────────────
//
// The floor above checks that a NON_VERBAL or PRE_SYMBOLIC variant EXISTS.
// These checks ask whether it is a different task fit for that level (audit
// CT1, CT3). They run in measure mode: `measureLevelClaims` reports findings
// and counts and blocks nothing, because most seed variants are templates
// today and the seed registry refuses to load a pack with any floor issue.
// CC11 folds them into `validateAuthoredPackFloor` once the counts are zero
// or the levels are honestly unclaimed. There is no allowlist.

/** How the level-claim checks run. CC11 switches this to "enforce". */
export const LEVEL_CLAIM_CHECK_MODE: "measure" | "enforce" = "measure";

/** The two levels whose claims these checks measure. */
export const LEVEL_CLAIM_LEVELS = ["NON_VERBAL", "PRE_SYMBOLIC"] as const;
export type LevelClaimLevel = (typeof LEVEL_CLAIM_LEVELS)[number];

/**
 * What a variant at each level may ask of the learner. `readingLoad` names
 * the `READING_LOADS` step in `@aivo/aivo-intelligence-contracts` the level
 * sits at; `maxPromptWords` is how this floor measures it on the variant's
 * prompt. `maxChoices` matches the two-cell limit of the NON_VERBAL
 * transform and the choice load of the early communication stages (D3).
 * The word limits are the lead's working numbers for measure mode, not a
 * specialist's: confirm them with the SLP sign-off before CC11 enforces.
 */
export interface LevelClaimLimits {
  readingLoad: "short" | "symbols";
  maxPromptWords: number;
  maxChoices: number;
  maxChoiceLabelWords: number;
}

export const LEVEL_CLAIM_LIMITS: Readonly<Record<LevelClaimLevel, LevelClaimLimits>> = Object.freeze({
  NON_VERBAL: Object.freeze({ readingLoad: "short", maxPromptWords: 20, maxChoices: 2, maxChoiceLabelWords: 3 }),
  PRE_SYMBOLIC: Object.freeze({ readingLoad: "symbols", maxPromptWords: 12, maxChoices: 2, maxChoiceLabelWords: 2 }),
});

/**
 * A STANDARD prompt shorter than this (in words, after normalising) is not
 * compared: "Tap the cat." can be the right prompt at every level. The
 * templates the audit found repeat whole grade-level prompts.
 */
export const MIN_COMPARED_STANDARD_WORDS = 4;

export type LevelClaimFindingCode =
  | "level_variant_missing"
  | "level_variant_authorship_undeclared"
  | "level_variant_template"
  | "agent_checked_without_review"
  | "agent_batch_withdrawn"
  | "level_variant_repeats_standard_prompt"
  | "level_variant_reading_load"
  | "level_variant_choice_count"
  | "level_variant_label_length"
  | "pre_symbolic_literacy_claim_unobserved";

export interface LevelClaimFinding {
  code: LevelClaimFindingCode;
  activityId: string;
  level: LevelClaimLevel;
  detail: string;
}

/** Authorships whose claims can count: every one except `template`. */
export const COUNTED_AUTHORSHIPS = ["human", "generated_reviewed", "agent_checked"] as const;
export type CountedAuthorship = (typeof COUNTED_AUTHORSHIPS)[number];

export interface LevelClaimCount {
  /** Activities that declare the level (in a pack that has not left it unclaimed). */
  claimed: number;
  /** Claimed activities with no finding at that level: the claims that count. */
  counted: number;
  /** The counted claims by how the variant was written and checked. */
  countedBy: Record<CountedAuthorship, number>;
}

export interface LevelClaimMeasure {
  packId: string;
  mode: "measure" | "enforce";
  levels: Record<LevelClaimLevel, LevelClaimCount>;
  findings: LevelClaimFinding[];
}

/**
 * Batches of `agent_checked` variants withdrawn after a failed sample audit
 * (D4 as amended 2026-12-06). A variant whose `agentReview.batch` is listed
 * here is not served and does not count, so withdrawing a batch is a
 * one-line change. Remove the batch once its variants are rewritten under
 * a new batch id.
 */
export const WITHDRAWN_AGENT_BATCHES: readonly string[] = Object.freeze([]);

/**
 * After-release sample audit of `agent_checked` batches (D4 as amended
 * 2026-12-06): a reviewer checks a random sample of this many variants from
 * each batch (all of them when the batch is smaller). The batch stays when
 * at most `AGENT_BATCH_MAX_UNFIT` are judged unfit for the level; otherwise
 * it is withdrawn and rewritten. Working numbers, set by the lead.
 */
export const AGENT_BATCH_SAMPLE_SIZE = 50;
export const AGENT_BATCH_MAX_UNFIT = 2;

/** Lower case, letters and digits only, single spaces. */
export function normaliseClaimText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function wordCount(text: string): number {
  const n = normaliseClaimText(text);
  return n.length === 0 ? 0 : n.split(" ").length;
}

/**
 * True when a skill asks the learner to decode, encode (spell) or write:
 * CCSS RF.3 and RF.4, L.2, any W standard, and every skill in a writing
 * pack. Phonological awareness (RF.2) is oral and is not included.
 */
export function isDecodingEncodingOrWritingSkill(skillId: string, packSubject?: string): boolean {
  if (packSubject === "writing") return true;
  return /(^|\.)RF\.[34]([a-z.]|$)/.test(skillId) || /(^|\.)L\.2([a-z.]|$)/.test(skillId) || /(^|\.)W\.\d/.test(skillId);
}

/** Why an `agentReview` record does not show an independent review, or null. */
export function agentReviewIssue(review: AgentReview | undefined): string | null {
  if (!review) return "has no agentReview record";
  for (const key of ["writer", "reviewer", "reviewedAt", "batch"] as const) {
    if (!nonEmpty(review[key])) return `has an empty agentReview.${key}`;
  }
  if (Number.isNaN(Date.parse(review.reviewedAt))) return "has an agentReview.reviewedAt that is not a date";
  if (review.writer.trim().toLowerCase() === review.reviewer.trim().toLowerCase()) {
    return "was reviewed by the agent run that wrote it";
  }
  return null;
}

export interface LevelVariantCheckOptions {
  /** Defaults to `WITHDRAWN_AGENT_BATCHES`. */
  withdrawnBatches?: readonly string[];
}

/**
 * The level-claim findings for one activity's variant at NON_VERBAL or
 * PRE_SYMBOLIC. The caller decides whether the activity claims the level.
 * A variant passes when it exists, is not a template (declared or by
 * default), carries an independent `agentReview` if it is `agent_checked`
 * and its batch is not withdrawn, does not contain the STANDARD prompt, and
 * meets the level's reading load, choice count and label length. A
 * PRE_SYMBOLIC variant for a decoding, encoding or writing skill also needs
 * observational scoring and an evidence claim, except in the unscored
 * instruction and reteach phases. tutor-runtime serves an `agent_checked`
 * variant only when this returns nothing (D4 as amended 2026-12-06).
 */
export function levelVariantFindings(
  activity: Activity,
  level: LevelClaimLevel,
  packSubject?: string,
  opts: LevelVariantCheckOptions = {},
): LevelClaimFinding[] {
  const findings: LevelClaimFinding[] = [];
  const add = (code: LevelClaimFindingCode, detail: string) =>
    findings.push({ code, activityId: activity.id, level, detail });
  const limits = LEVEL_CLAIM_LIMITS[level];
  const variant = activity.adaptations?.variants?.[level];

  if (!variant || !nonEmpty(variant.prompt)) {
    add("level_variant_missing", `Activity "${activity.id}" claims ${level} with no authored variant prompt.`);
    return findings;
  }

  const authorship = variantAuthorship(level, variant);
  if (!variant.authoredBy) {
    add(
      "level_variant_authorship_undeclared",
      `Activity "${activity.id}" ${level} variant does not declare authoredBy, so it reads as a template and does not count.`,
    );
  } else if (authorship === "template") {
    add("level_variant_template", `Activity "${activity.id}" ${level} variant is a template; templates never count toward a level claim.`);
  } else if (authorship === "agent_checked") {
    const issue = agentReviewIssue(variant.agentReview);
    if (issue) {
      add(
        "agent_checked_without_review",
        `Activity "${activity.id}" ${level} variant is agent_checked but ${issue}; an agent-written variant needs a review by a separate agent run.`,
      );
    } else if ((opts.withdrawnBatches ?? WITHDRAWN_AGENT_BATCHES).includes(variant.agentReview!.batch)) {
      add(
        "agent_batch_withdrawn",
        `Activity "${activity.id}" ${level} variant is in batch "${variant.agentReview!.batch}", withdrawn after its sample audit.`,
      );
    }
  }

  const standardPrompts = [activity.prompt, activity.adaptations?.variants?.STANDARD?.prompt]
    .filter((p): p is string => typeof p === "string")
    .map(normaliseClaimText)
    .filter((p) => p.split(" ").length >= MIN_COMPARED_STANDARD_WORDS);
  const variantPrompt = normaliseClaimText(variant.prompt);
  if (standardPrompts.some((p) => variantPrompt.includes(p))) {
    add(
      "level_variant_repeats_standard_prompt",
      `Activity "${activity.id}" ${level} variant contains the STANDARD prompt; a level variant is a different task, not the grade-level prompt with a sentence added.`,
    );
  }

  const words = wordCount(variant.prompt);
  if (words > limits.maxPromptWords) {
    add(
      "level_variant_reading_load",
      `Activity "${activity.id}" ${level} variant prompt has ${words} words; ${level} allows ${limits.maxPromptWords} (reading load "${limits.readingLoad}").`,
    );
  }

  const choices =
    variant.choices ?? (variant.type !== undefined && variant.type !== activity.type ? undefined : activity.choices);
  if (choices && choices.length > limits.maxChoices) {
    add(
      "level_variant_choice_count",
      `Activity "${activity.id}" ${level} offers ${choices.length} choices${variant.choices ? "" : " (the STANDARD list)"}; ${level} allows ${limits.maxChoices}.`,
    );
  }
  const longLabels = (choices ?? []).filter((c) => wordCount(c.label) > limits.maxChoiceLabelWords);
  if (longLabels.length > 0) {
    add(
      "level_variant_label_length",
      `Activity "${activity.id}" ${level} has ${longLabels.length} choice label(s) over ${limits.maxChoiceLabelWords} words (first: "${longLabels[0]!.id}").`,
    );
  }

  if (
    level === "PRE_SYMBOLIC" &&
    !UNSCORED_PHASES.has(activity.phase ?? "") &&
    isDecodingEncodingOrWritingSkill(activity.skillId, packSubject) &&
    (variantScoring(variant) !== "observational" || !variant.evidenceClaim)
  ) {
    add(
      "pre_symbolic_literacy_claim_unobserved",
      `Activity "${activity.id}" claims PRE_SYMBOLIC on decoding, encoding or writing skill "${activity.skillId}" without observational scoring and an evidence claim; leave the level unclaimed or say what the learner's response can show.`,
    );
  }

  return findings;
}

/**
 * Measure the NON_VERBAL and PRE_SYMBOLIC claims of one pack with
 * `levelVariantFindings`. Read-only; never throws on content. A claim counts
 * only with no finding; counted claims are split by authorship so the
 * register shows how much rests on agent checks alone.
 */
export function measureLevelClaims(pack: ContentPack, opts: LevelVariantCheckOptions = {}): LevelClaimMeasure {
  const findings: LevelClaimFinding[] = [];
  const emptyCount = (): LevelClaimCount => ({
    claimed: 0,
    counted: 0,
    countedBy: { human: 0, generated_reviewed: 0, agent_checked: 0 },
  });
  const levels: Record<LevelClaimLevel, LevelClaimCount> = { NON_VERBAL: emptyCount(), PRE_SYMBOLIC: emptyCount() };
  const unclaimed = new Set(Object.keys(pack.unclaimedLevels ?? {}));
  const subject = String(pack.subject);

  for (const activity of pack.activities ?? []) {
    const declared = new Set(declaredLevels(activity));
    for (const level of LEVEL_CLAIM_LEVELS) {
      if (!declared.has(level) || unclaimed.has(level)) continue;
      levels[level].claimed += 1;
      const found = levelVariantFindings(activity, level, subject, opts);
      findings.push(...found);
      if (found.length > 0) continue;
      levels[level].counted += 1;
      const authorship = variantAuthorship(level, activity.adaptations?.variants?.[level]);
      if (authorship && authorship !== "template") levels[level].countedBy[authorship] += 1;
    }
  }

  return { packId: pack.id, mode: LEVEL_CLAIM_CHECK_MODE, levels, findings };
}

// ─────────────────────── instructional sequence ────────────────────────

function checkSequence(pack: ContentPack, issues: ContentPackIssue[]): void {
  const activities = pack.activities ?? [];
  const counts = new Map<InstructionalPhase, number>(
    INSTRUCTIONAL_PHASES.map((phase) => [phase, 0]),
  );

  for (const activity of activities) {
    const phase = activity.phase;
    if (!phase || !INSTRUCTIONAL_PHASES.includes(phase)) {
      issues.push({
        code: "missing_instructional_phase",
        refId: activity.id,
        detail: `Activity "${activity.id}" has no instructional phase; every published activity must declare where it sits in the teaching arc (${INSTRUCTIONAL_PHASES.join(", ")}).`,
      });
      continue;
    }
    counts.set(phase, (counts.get(phase) ?? 0) + 1);
  }

  for (const phase of INSTRUCTIONAL_PHASES) {
    const min = PHASE_MINIMUMS[phase];
    const count = counts.get(phase) ?? 0;
    if (count < min) {
      issues.push({
        code: "insufficient_phase_coverage",
        detail: `Pack "${pack.id}" has ${count} ${phase} activit${count === 1 ? "y" : "ies"}; a complete instructional sequence needs at least ${min}.`,
      });
    }
  }

  if (activities.length > 0 && activities[0].phase !== "instruction") {
    issues.push({
      code: "invalid_sequence_order",
      refId: activities[0].id,
      detail: `Pack "${pack.id}" must open with an instruction activity; it opens with "${activities[0].phase ?? "(none)"}" ("${activities[0].id}").`,
    });
  }

  const firstIndex = (phase: InstructionalPhase): number =>
    activities.findIndex((a) => a.phase === phase);
  const firstSummative = firstIndex("summative");
  if (firstSummative !== -1) {
    const firstIndependent = firstIndex("independent_practice");
    const firstFormative = firstIndex("formative_check");
    if (firstIndependent === -1 || firstIndependent > firstSummative) {
      issues.push({
        code: "invalid_sequence_order",
        refId: activities[firstSummative].id,
        detail: `Pack "${pack.id}" places summative evidence before any independent practice; learners must practice independently before being assessed.`,
      });
    }
    if (firstFormative === -1 || firstFormative > firstSummative) {
      issues.push({
        code: "invalid_sequence_order",
        refId: activities[firstSummative].id,
        detail: `Pack "${pack.id}" places summative evidence before any formative check; formative checks must inform reteaching before the summative assessment.`,
      });
    }
  }
}

// ─────────────────────────────── rubrics ───────────────────────────────

function rubricIssues(rubric: Rubric, activityId: string): string[] {
  const problems: string[] = [];
  if (!Array.isArray(rubric.criteria) || rubric.criteria.length < 2) {
    problems.push("needs at least two criteria");
    return problems;
  }
  const criterionIds = new Set<string>();
  for (const criterion of rubric.criteria) {
    if (!nonEmpty(criterion.id) || criterionIds.has(criterion.id)) {
      problems.push(`criterion ids must be non-empty and unique (saw "${criterion.id}")`);
    }
    criterionIds.add(criterion.id);
    if (!nonEmpty(criterion.description)) {
      problems.push(`criterion "${criterion.id}" is missing a description`);
    }
    if (!Array.isArray(criterion.levels) || criterion.levels.length < 3) {
      problems.push(`criterion "${criterion.id}" needs at least three achievement levels`);
      continue;
    }
    const scores = new Set<number>();
    for (const level of criterion.levels) {
      if (typeof level.score !== "number" || scores.has(level.score)) {
        problems.push(`criterion "${criterion.id}" level scores must be unique numbers`);
      }
      scores.add(level.score);
      if (!nonEmpty(level.label) || !nonEmpty(level.descriptor)) {
        problems.push(
          `criterion "${criterion.id}" score ${level.score} needs a label and an observable descriptor`,
        );
      }
    }
  }
  void activityId;
  return problems;
}

function checkRubrics(pack: ContentPack, issues: ContentPackIssue[]): void {
  for (const activity of pack.activities ?? []) {
    const needsRubric =
      activity.phase === "summative" || activity.freeForm === true || activity.type === "draw";
    if (!needsRubric) {
      if (activity.rubric) {
        const problems = rubricIssues(activity.rubric, activity.id);
        for (const problem of problems) {
          issues.push({
            code: "invalid_rubric",
            refId: activity.id,
            detail: `Activity "${activity.id}" rubric is invalid: ${problem}.`,
          });
        }
      }
      continue;
    }
    if (!activity.rubric) {
      issues.push({
        code: "missing_rubric",
        refId: activity.id,
        detail: `Activity "${activity.id}" (${activity.phase === "summative" ? "summative" : activity.type === "draw" ? "draw" : "free-form"}) requires a scoring rubric; constructed-response evidence cannot be scored by an answer key.`,
      });
      continue;
    }
    for (const problem of rubricIssues(activity.rubric, activity.id)) {
      issues.push({
        code: "invalid_rubric",
        refId: activity.id,
        detail: `Activity "${activity.id}" rubric is invalid: ${problem}.`,
      });
    }
  }
}

// ──────────────────────── asset / modality floor ────────────────────────

function checkAssetFloor(pack: ContentPack, issues: ContentPackIssue[]): void {
  const assets = pack.assets ?? [];
  if (assets.length < MIN_ASSETS) {
    issues.push({
      code: "insufficient_assets",
      detail: `Pack "${pack.id}" has ${assets.length} asset${assets.length === 1 ? "" : "s"}; a publishable pack needs at least ${MIN_ASSETS} real, checksum-verified assets (inline SVGs count) — an empty asset list cannot satisfy the production-authoring contract.`,
    });
  }
  for (const asset of assets) {
    // validateContentPack covers image/video alt; the publish floor extends
    // the accessibility-description requirement to inline SVGs.
    if (asset.kind === "inline_svg" && !nonEmpty(asset.alt)) {
      issues.push({
        code: "missing_asset_alt",
        refId: asset.id,
        detail: `inline_svg asset "${asset.id}" is missing an accessibility description (alt); every published visual asset needs one.`,
      });
    }
  }

  const activities = pack.activities ?? [];
  const withAssets = activities.filter((a) => (a.assetRefs ?? []).length > 0).length;
  if (withAssets < MIN_ACTIVITIES_WITH_ASSETS) {
    issues.push({
      code: "insufficient_visual_support",
      detail: `Pack "${pack.id}" has ${withAssets} activities referencing assets; at least ${MIN_ACTIVITIES_WITH_ASSETS} must carry visual/audio support so non-text modalities are real, not incidental.`,
    });
  }

  const modalities = new Set(activities.map((a) => a.type));
  if (modalities.size < MIN_DISTINCT_MODALITIES) {
    issues.push({
      code: "insufficient_modalities",
      detail: `Pack "${pack.id}" uses ${modalities.size} activity type${modalities.size === 1 ? "" : "s"} (${[...modalities].join(", ")}); a publishable pack needs at least ${MIN_DISTINCT_MODALITIES} distinct modalities so learners are not locked into one interaction pattern.`,
    });
  }
}

// ────────────────────────────── the floor ──────────────────────────────

/**
 * The publishable floor: everything `validateContentPack` checks PLUS the
 * review/digest chain, production reviewer/publisher identities, publish-date
 * enforcement, skill-graph membership, standards↔skills alignment, asset
 * checksums and minimums, complete instructional sequence, rubrics for
 * constructed-response evidence, and explicit five-level adaptation
 * authoring. An empty result means the pack may be published / served as
 * real authored content.
 */
export function validateAuthoredPackFloor(
  pack: ContentPack,
  opts: AuthoredPackFloorOptions = {},
): ContentPackIssue[] {
  const resolveGraph = opts.resolveGraph ?? getSeedGraph;
  const nowMs =
    opts.now === undefined
      ? Date.now()
      : typeof opts.now === "number"
        ? opts.now
        : opts.now.getTime();
  const issues = validateContentPack(pack);

  checkReview(pack, issues);
  checkIdentities(pack, issues);
  checkPublishDates(pack, nowMs, issues);
  const skillsById = checkSkillGraphs(pack, resolveGraph, issues);
  checkStandardsAlignment(pack, skillsById, issues);
  for (const asset of pack.assets ?? []) checkAssetChecksum(pack, asset, issues);
  checkAssetFloor(pack, issues);
  checkSequence(pack, issues);
  checkRubrics(pack, issues);
  checkAdaptations(pack, issues);
  // CX11: no eye-contact demand and no masking scored as correct.
  issues.push(...neurodiversityLintIssues(pack));

  return issues;
}

/**
 * True iff the pack is servable to learners *right now*: it clears the
 * publish floor AND its publishedAt is not in the future. Registry loaders
 * and serving paths use this so unpublished / future-dated packs are never
 * delivered.
 */
export function isServableAuthoredPack(
  pack: ContentPack,
  opts: AuthoredPackFloorOptions = {},
): boolean {
  return validateAuthoredPackFloor(pack, opts).length === 0;
}

/** Convenience: true iff the pack clears the publishable floor. */
export function meetsAuthoredPackFloor(
  pack: ContentPack,
  opts: AuthoredPackFloorOptions = {},
): boolean {
  return validateAuthoredPackFloor(pack, opts).length === 0;
}
