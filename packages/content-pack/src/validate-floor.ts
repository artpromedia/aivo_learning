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
 *
 * admin-svc's content-cms publish route enforces this floor server-side;
 * tutor-svc enforces it on starter packs at boot; and the seed registry
 * computes `isRealAuthoredPack` from it.
 */
import { getSeedGraph, indexGraph } from "@aivo/skill-graphs";
import type { GradeBand, Skill, SkillGraph } from "@aivo/skill-graphs";
import type { Activity, Asset, ContentPack, ContentPackIssue, PackReview } from "./types.js";
import { validateContentPack } from "./validate.js";
import { computeContentDigest, sha256Hex, SHA256_HEX_RE } from "./digest.js";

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
): void {
  if (!Array.isArray(pack.skillGraphRefs) || pack.skillGraphRefs.length === 0) {
    issues.push({
      code: "missing_required_field",
      detail: `Pack "${pack.id}" declares no skillGraphRefs; a publishable pack must anchor to at least one skill graph.`,
    });
    return;
  }

  const skillsById = new Map<string, Skill>();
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

  if (skillsById.size === 0) return; // every ref was unknown — already reported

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

/** Effective levels an activity serves: its own declaration, else the
 * pack default, else universal (all five). */
function effectiveLevels(pack: ContentPack, activity: Activity): readonly FunctioningLevelName[] {
  return (
    activity.adaptations?.functioningLevels ??
    pack.defaultAdaptations?.functioningLevels ??
    FUNCTIONING_LEVELS
  );
}

function checkLevelCoverage(pack: ContentPack, issues: ContentPackIssue[]): void {
  const counts = new Map<FunctioningLevelName, number>(
    FUNCTIONING_LEVELS.map((level) => [level, 0]),
  );
  for (const activity of pack.activities ?? []) {
    for (const level of effectiveLevels(pack, activity)) {
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
  }
  for (const level of FUNCTIONING_LEVELS) {
    if ((counts.get(level) ?? 0) < 1) {
      issues.push({
        code: "missing_functioning_level",
        detail: `Pack "${pack.id}" has no activity serving functioning level ${level}; a publishable pack needs at least one activity per level (all five).`,
      });
    }
  }
}

// ────────────────────────────── the floor ──────────────────────────────

/**
 * The publishable floor: everything `validateContentPack` checks PLUS the
 * review/digest chain, skill-graph membership, asset checksums, and
 * five-level coverage. An empty result means the pack may be published /
 * served as real authored content.
 */
export function validateAuthoredPackFloor(
  pack: ContentPack,
  opts: AuthoredPackFloorOptions = {},
): ContentPackIssue[] {
  const resolveGraph = opts.resolveGraph ?? getSeedGraph;
  const issues = validateContentPack(pack);

  checkReview(pack, issues);
  checkSkillGraphs(pack, resolveGraph, issues);
  for (const asset of pack.assets ?? []) checkAssetChecksum(pack, asset, issues);
  checkLevelCoverage(pack, issues);

  return issues;
}

/** Convenience: true iff the pack clears the publishable floor. */
export function meetsAuthoredPackFloor(
  pack: ContentPack,
  opts: AuthoredPackFloorOptions = {},
): boolean {
  return validateAuthoredPackFloor(pack, opts).length === 0;
}
